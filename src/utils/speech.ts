import { ensureAudioSessionPlayback, unlockMobileAudio } from './mobileAudio';

export type SpeechAccent = 'en-US' | 'en-GB';

// Prevent iOS Safari / Android Chrome from garbage-collecting an active
// SpeechSynthesisUtterance before playback finishes.
let activeUtterance: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesListenerAttached = false;
let speakGeneration = 0;
let startWatchdogTimer: number | null = null;
let keepAliveInterval: number | null = null;

// Novelty/robotic Apple voices that often sit first alphabetically in iOS getVoices()
const EXCLUDED_VOICE_NAMES = [
  'albert',
  'bad news',
  'bahh',
  'bells',
  'boing',
  'bubbles',
  'cellos',
  'deranged',
  'eddy',
  'flo',
  'good news',
  'grandma',
  'grandpa',
  'hysterical',
  'jester',
  'organ',
  'reed',
  'rocko',
  'sandy',
  'shelley',
  'superstar',
  'trinoids',
  'whisper',
  'wobble',
  'zarvox',
];

const PREFERRED_US_VOICES = [
  'samantha',
  'ava',
  'allison',
  'nicky',
  'alex',
  'siri',
  'google us english',
  'microsoft aria',
  'microsoft jenny',
  'microsoft guy',
];

const PREFERRED_GB_VOICES = [
  'daniel',
  'serena',
  'martha',
  'kate',
  'arthur',
  'oliver',
  'siri',
  'google uk english female',
  'google uk english male',
  'microsoft libby',
  'microsoft ryan',
];

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function normalizeLang(lang: string): string {
  return (lang || '').replace(/_/g, '-').toLowerCase();
}

function clearInternalTimers(): void {
  if (startWatchdogTimer !== null) {
    window.clearTimeout(startWatchdogTimer);
    startWatchdogTimer = null;
  }
  if (keepAliveInterval !== null) {
    window.clearInterval(keepAliveInterval);
    keepAliveInterval = null;
  }
}

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
  } catch {
    // Ignore voice query errors
  }
  return cachedVoices;
}

function ensureVoicesLoaded(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) return [];
  if (!voicesListenerAttached) {
    voicesListenerAttached = true;
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    } catch {
      // Fallback for older WebKit
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }
  return refreshVoices();
}

function isExcludedVoice(voice: SpeechSynthesisVoice): boolean {
  const lower = (voice.name || '').toLowerCase();
  return EXCLUDED_VOICE_NAMES.some((bad) => lower.includes(bad));
}

function selectBestVoice(accent: SpeechAccent): SpeechSynthesisVoice | null {
  const voices = ensureVoicesLoaded();
  if (voices.length === 0) return null;

  const targetLang = normalizeLang(accent);
  const preferredNames = accent === 'en-GB' ? PREFERRED_GB_VOICES : PREFERRED_US_VOICES;

  const usable = voices.filter((v) => !isExcludedVoice(v));
  const pool = usable.length > 0 ? usable : voices;

  const exactMatches = pool.filter((v) => normalizeLang(v.lang) === targetLang);
  const englishMatches = pool.filter((v) => normalizeLang(v.lang).startsWith('en'));

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    let score = 0;
    const name = (v.name || '').toLowerCase();
    const lang = normalizeLang(v.lang);

    if (lang === targetLang) score += 100;
    else if (lang.startsWith('en')) score += 40;

    // On mobile networks, localService voices are dramatically more reliable
    // than remote voices which silently fail or hang when offline/throttled.
    if (v.localService) score += 45;
    if (v.default) score += 10;

    const prefIdx = preferredNames.findIndex((p) => name.includes(p));
    if (prefIdx !== -1) {
      score += 60 - prefIdx * 3;
    }
    if (name.includes('enhanced') || name.includes('premium') || name.includes('natural')) {
      score += 18;
    }
    if (name.includes('compact')) {
      score -= 4;
    }
    return score;
  };

  const candidates = exactMatches.length > 0 ? exactMatches : englishMatches;
  if (candidates.length === 0) return null;

  return [...candidates].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0] ?? null;
}

function isLikelyIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  );
}

/**
 * Safely dispatches a SpeechSynthesisUtterance on mobile & desktop browsers:
 * - Routes audio through iOS playback session
 * - Avoids blind cancel() on idle iOS WebKit queues (prevents silent swallow bug)
 * - Resumes paused queues after screen lock / backgrounding
 * - Keeps strong reference to prevent GC
 * - Adds a gentle watchdog retry if mobile WebKit stalls before onstart
 */
function dispatchUtterance(
  utterance: SpeechSynthesisUtterance,
  generation: number,
  onStartHook?: () => void,
  onDoneHook?: () => void
): void {
  const synth = window.speechSynthesis;
  let started = false;
  let finished = false;
  let retried = false;

  const finalize = () => {
    if (finished) return;
    finished = true;
    clearInternalTimers();
    if (generation === speakGeneration) {
      activeUtterance = null;
      onDoneHook?.();
    }
  };

  utterance.onstart = () => {
    if (generation !== speakGeneration || finished) return;
    started = true;
    if (startWatchdogTimer !== null) {
      window.clearTimeout(startWatchdogTimer);
      startWatchdogTimer = null;
    }
    onStartHook?.();

    // Guard against Chrome Mobile / Safari auto-pausing mid-sentence
    keepAliveInterval = window.setInterval(() => {
      if (generation !== speakGeneration || finished) {
        clearInternalTimers();
        return;
      }
      try {
        if (synth.paused) {
          synth.resume();
        }
      } catch {
        // Ignore
      }
    }, 3500);
  };

  utterance.onend = finalize;
  utterance.onerror = (event) => {
    // 'interrupted' / 'canceled' happen when the user taps a newer word
    if (generation !== speakGeneration) return;
    const errType = (event as SpeechSynthesisErrorEvent | undefined)?.error;
    if (!started && !retried && errType !== 'canceled' && errType !== 'interrupted') {
      retried = true;
      try {
        // Retry once without explicit voice in case the selected voice failed to load on iOS
        utterance.voice = null;
        if (synth.paused) synth.resume();
        synth.speak(utterance);
        return;
      } catch {
        // Fall through to finalize
      }
    }
    finalize();
  };

  activeUtterance = utterance;

  const wasActive = synth.speaking || synth.pending;
  if (wasActive) {
    try {
      synth.cancel();
    } catch {
      // Ignore
    }
  }
  try {
    if (synth.paused) {
      synth.resume();
    }
  } catch {
    // Ignore
  }

  // On iOS Safari, calling cancel() and speak() in the exact same synchronous tick
  // when speech was actively playing can occasionally cancel the newly queued utterance.
  // We speak immediately (preserving user gesture activation) AND arm a quick watchdog
  // that detects if iOS swallowed the utterance and re-dispatches cleanly.
  synth.speak(utterance);

  startWatchdogTimer = window.setTimeout(() => {
    startWatchdogTimer = null;
    if (generation !== speakGeneration || started || finished) return;

    try {
      if (synth.paused) {
        synth.resume();
      }
      if (!synth.speaking && !synth.pending && !retried) {
        retried = true;
        // On iOS, if cancel() swallowed the first speak(), speaking once more wakes it up.
        if (isLikelyIOS() && wasActive) {
          utterance.voice = null;
        }
        synth.speak(utterance);
      }
    } catch {
      // Ignore
    }
  }, wasActive && isLikelyIOS() ? 180 : 420);
}

export function speakEnglish(
  text: string,
  options?: { accent?: SpeechAccent; rate?: number; onEnd?: () => void }
): void {
  const cleaned = text.trim();
  if (!isSpeechSupported() || !cleaned) {
    options?.onEnd?.();
    return;
  }

  ensureAudioSessionPlayback();
  unlockMobileAudio();
  clearInternalTimers();
  const generation = ++speakGeneration;

  try {
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const accent = options?.accent ?? 'en-US';
    utterance.lang = accent;
    utterance.rate = Math.max(0.5, Math.min(2.0, options?.rate ?? 0.92));
    utterance.pitch = 1;
    utterance.volume = 1;

    const chosenVoice = selectBestVoice(accent);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    dispatchUtterance(utterance, generation, undefined, options?.onEnd);
  } catch {
    activeUtterance = null;
    options?.onEnd?.();
  }
}

export function stopSpeaking(): void {
  speakGeneration += 1;
  clearInternalTimers();
  activeUtterance = null;
  if (isSpeechSupported()) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore
    }
  }
}

export interface WordTrackingSpeechController {
  stop: () => void;
}

/**
 * Speaks an English sentence while emitting the active word index (0-based across
 * whitespace-delimited tokens) using native SpeechSynthesis boundary events with
 * a calibrated timer fallback for engines that do not fire boundary events.
 */
export function speakEnglishWithWordTracking(
  text: string,
  options?: {
    accent?: SpeechAccent;
    rate?: number;
    onWordIndex?: (wordIndex: number) => void;
    onEnd?: () => void;
  }
): WordTrackingSpeechController {
  const cleaned = text.trim();
  if (!isSpeechSupported() || !cleaned) {
    options?.onEnd?.();
    return { stop: () => undefined };
  }

  ensureAudioSessionPlayback();
  unlockMobileAudio();
  clearInternalTimers();
  const generation = ++speakGeneration;

  // Build character ranges for each whitespace-delimited token
  const tokenStarts: number[] = [];
  const regex = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    tokenStarts.push(match.index);
  }

  let stopped = false;
  let boundaryReceived = false;
  let fallbackInterval: number | null = null;
  let fallbackStartTimer: number | null = null;

  const clearTimers = () => {
    if (fallbackInterval !== null) {
      window.clearInterval(fallbackInterval);
      fallbackInterval = null;
    }
    if (fallbackStartTimer !== null) {
      window.clearTimeout(fallbackStartTimer);
      fallbackStartTimer = null;
    }
  };

  const finish = () => {
    clearTimers();
    if (!stopped) {
      stopped = true;
      options?.onWordIndex?.(-1);
      options?.onEnd?.();
    }
  };

  try {
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const accent = options?.accent ?? 'en-US';
    const rate = Math.max(0.5, Math.min(2.0, options?.rate ?? 0.92));
    utterance.lang = accent;
    utterance.rate = rate;
    utterance.pitch = 1;
    utterance.volume = 1;

    const chosenVoice = selectBestVoice(accent);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    utterance.onboundary = (event) => {
      if (stopped || generation !== speakGeneration) return;
      if (event.name && event.name !== 'word') return;
      boundaryReceived = true;
      clearTimers();
      const charIdx = event.charIndex;
      let matchedIndex = 0;
      for (let i = 0; i < tokenStarts.length; i++) {
        if (tokenStarts[i] <= charIdx) {
          matchedIndex = i;
        } else {
          break;
        }
      }
      options?.onWordIndex?.(matchedIndex);
    };

    dispatchUtterance(
      utterance,
      generation,
      () => {
        if (stopped || generation !== speakGeneration) return;
        options?.onWordIndex?.(0);
        // If browser does not emit boundary events within 420ms, activate smooth fallback pacing
        fallbackStartTimer = window.setTimeout(() => {
          if (stopped || boundaryReceived || tokenStarts.length <= 1) return;
          let idx = 1;
          const msPerWord = Math.max(190, Math.round(355 / Math.max(0.5, rate)));
          fallbackInterval = window.setInterval(() => {
            if (stopped || boundaryReceived) {
              clearTimers();
              return;
            }
            if (idx < tokenStarts.length) {
              options?.onWordIndex?.(idx);
              idx += 1;
            } else {
              clearTimers();
            }
          }, msPerWord);
        }, 420);
      },
      finish
    );
  } catch {
    finish();
  }

  return {
    stop: () => {
      stopped = true;
      clearTimers();
      options?.onWordIndex?.(-1);
      stopSpeaking();
    },
  };
}

// Pre-warm voice cache as soon as the module loads in browser environments
if (isSpeechSupported()) {
  ensureVoicesLoaded();
}
