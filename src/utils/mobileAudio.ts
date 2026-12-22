// Unified mobile-safe Web Audio & HTML5 Audio unlock/recovery layer for iOS Safari,
// iOS Standalone PWA, and Android Chrome.

type ExtendedAudioContextState = AudioContextState | 'interrupted';

interface NavigatorWithAudioSession extends Navigator {
  audioSession?: {
    type: string;
  };
}

// 44-byte minimal silent PCM WAV (8kHz, 8-bit mono, 1 sample) used to prime
// iOS hardware media playback routing on user gesture.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

let sharedAudioCtx: AudioContext | null = null;
let sharedAudioPrimed = false;
let htmlAudioElement: HTMLAudioElement | null = null;
let htmlAudioPrimed = false;
let listenersAttached = false;
let speechPrimed = false;
let activeRecordingSessions = 0;

const managedContexts = new Set<AudioContext>();

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

/**
 * Configures iOS 17+ Safari AudioSession to 'playback' so Web Audio, HTML5 Audio,
 * and TTS play through the Media channel even if the physical iPhone mute switch is on.
 * Skips switching while a microphone recording session is active so iOS does not
 * block or silence getUserMedia / MediaRecorder.
 */
export function ensureAudioSessionPlayback(): void {
  if (typeof navigator === 'undefined' || activeRecordingSessions > 0) return;
  try {
    const nav = navigator as NavigatorWithAudioSession;
    if (nav.audioSession && nav.audioSession.type !== 'playback') {
      nav.audioSession.type = 'playback';
    }
  } catch {
    // Ignore on browsers that restrict or do not implement navigator.audioSession
  }
}

/**
 * Switches iOS 17+ Safari AudioSession to 'play-and-record' (falling back to 'auto')
 * before starting microphone capture so getUserMedia/MediaRecorder succeeds reliably.
 */
export function beginAudioSessionRecord(): void {
  activeRecordingSessions += 1;
  if (typeof navigator === 'undefined') return;
  try {
    const nav = navigator as NavigatorWithAudioSession;
    if (!nav.audioSession) return;
    if (nav.audioSession.type !== 'play-and-record') {
      try {
        nav.audioSession.type = 'play-and-record';
      } catch {
        nav.audioSession.type = 'auto';
      }
    }
  } catch {
    // Ignore on browsers that restrict or do not implement navigator.audioSession
  }
}

/**
 * Releases a recording session lock and restores 'playback' routing once all
 * active microphone captures have finished.
 */
export function endAudioSessionRecord(): void {
  activeRecordingSessions = Math.max(0, activeRecordingSessions - 1);
  if (activeRecordingSessions === 0) {
    ensureAudioSessionPlayback();
  }
}

export function isContextInactive(ctx: AudioContext): boolean {
  const state = ctx.state as ExtendedAudioContextState;
  return state === 'suspended' || state === 'interrupted';
}

export function registerManagedAudioContext(ctx: AudioContext): void {
  managedContexts.add(ctx);
}

export function unregisterManagedAudioContext(ctx: AudioContext): void {
  managedContexts.delete(ctx);
}

function playSilentWebAudioPulse(ctx: AudioContext): void {
  try {
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Ignore silent pulse errors
  }
}

/**
 * Returns a single shared AudioContext reused across Cockpit SFX, Game SFX,
 * Mountain Climb SFX, and decoded Studio AI TTS playback so Safari never hits
 * its strict concurrent AudioContext limit.
 */
export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  ensureAudioSessionPlayback();
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
      sharedAudioPrimed = false;
      sharedAudioCtx.onstatechange = () => {
        if (sharedAudioCtx && isContextInactive(sharedAudioCtx)) {
          sharedAudioPrimed = false;
        }
      };
    }
    if (isContextInactive(sharedAudioCtx)) {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Returns a reusable HTMLAudioElement configured with playsInline for iOS.
 */
export function getReusableHtmlAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!htmlAudioElement) {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
    htmlAudioElement = el;
  }
  return htmlAudioElement;
}

function primeHtmlAudioOnce(): void {
  if (htmlAudioPrimed || typeof window === 'undefined') return;
  const el = getReusableHtmlAudio();
  if (!el) return;
  // Never disturb active media playback on the shared element
  if (el.src && !el.paused && el.src !== SILENT_WAV_DATA_URI) {
    htmlAudioPrimed = true;
    return;
  }
  try {
    const prevMuted = el.muted;
    const prevVolume = el.volume;
    el.muted = true;
    el.volume = 0;
    el.src = SILENT_WAV_DATA_URI;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = prevMuted;
          el.volume = prevVolume;
          htmlAudioPrimed = true;
        })
        .catch(() => {
          el.muted = prevMuted;
          el.volume = prevVolume;
        });
    } else {
      el.muted = prevMuted;
      el.volume = prevVolume;
      htmlAudioPrimed = true;
    }
  } catch {
    // Ignore autoplay restriction errors
  }
}

function primeSpeechSynthesisOnce(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.paused) {
      synth.resume();
    }
    if (!speechPrimed) {
      // Trigger voice list population early on iOS / Android
      synth.getVoices();
      speechPrimed = true;
    }
  } catch {
    // Ignore
  }
}

/**
 * Synchronously unlocks iOS/Android Web Audio, HTML5 Audio, and SpeechSynthesis
 * inside a user gesture handler. Safe to call repeatedly.
 */
export function unlockMobileAudio(): void {
  if (typeof window === 'undefined' || activeRecordingSessions > 0) return;
  ensureAudioSessionPlayback();

  const ctx = getSharedAudioContext();
  if (ctx) {
    if (isContextInactive(ctx)) {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running' && !sharedAudioPrimed) {
            playSilentWebAudioPulse(ctx);
            sharedAudioPrimed = true;
          }
        })
        .catch(() => undefined);
    } else if (ctx.state === 'running' && !sharedAudioPrimed) {
      playSilentWebAudioPulse(ctx);
      sharedAudioPrimed = true;
    }
  }

  managedContexts.forEach((managedCtx) => {
    if (managedCtx.state === 'closed') {
      managedContexts.delete(managedCtx);
      return;
    }
    if (isContextInactive(managedCtx)) {
      void managedCtx.resume().catch(() => undefined);
    }
  });

  primeHtmlAudioOnce();
  primeSpeechSynthesisOnce();
}

/**
 * Runs a Web Audio synthesis callback only once the shared AudioContext is
 * actually in the 'running' state so notes are never silently dropped on the
 * first tap or immediately after waking from iOS lock screen / background.
 */
export function runWithRunningAudioContext(cb: (ctx: AudioContext) => void): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  if (ctx.state === 'running') {
    try {
      cb(ctx);
    } catch {
      // Ignore synthesis errors
    }
    return;
  }

  if (isContextInactive(ctx)) {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state !== 'running') return;
        if (!sharedAudioPrimed) {
          playSilentWebAudioPulse(ctx);
          sharedAudioPrimed = true;
        }
        try {
          cb(ctx);
        } catch {
          // Ignore synthesis errors
        }
      })
      .catch(() => undefined);
  }
}

export interface DecodedAudioPlaybackHandle {
  stop: () => void;
  setPlaybackRate: (rate: number) => void;
}

/**
 * Decodes and plays an audio file ArrayBuffer through the unlocked shared
 * AudioContext. On iOS Safari / PWA, this bypasses the async HTML5 Audio
 * autoplay restriction after network fetch delays and works reliably across
 * chained playlists ("Nghe tất cả").
 */
export async function playArrayBufferOnSharedContext(
  arrayBuffer: ArrayBuffer,
  options?: {
    playbackRate?: number;
    onEnded?: () => void;
  }
): Promise<DecodedAudioPlaybackHandle | null> {
  const ctx = getSharedAudioContext();
  if (!ctx) return null;

  try {
    if (isContextInactive(ctx)) {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return null;

    // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
    const copy = arrayBuffer.slice(0);
    const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      const maybePromise = ctx.decodeAudioData(
        copy,
        (buf) => resolve(buf),
        (err) => reject(err || new Error('decodeAudioData failed'))
      );
      if (maybePromise && typeof (maybePromise as Promise<AudioBuffer>).then === 'function') {
        (maybePromise as Promise<AudioBuffer>).then(resolve).catch(reject);
      }
    });

    const source = ctx.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = options?.playbackRate ?? 1.0;
    source.connect(ctx.destination);

    let stopped = false;
    source.onended = () => {
      if (!stopped) {
        stopped = true;
        options?.onEnded?.();
      }
    };

    source.start(0);

    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        source.onended = null;
        try {
          source.stop();
          source.disconnect();
        } catch {
          // Already stopped
        }
      },
      setPlaybackRate: (rate: number) => {
        if (stopped) return;
        try {
          source.playbackRate.setValueAtTime(rate, ctx.currentTime);
        } catch {
          source.playbackRate.value = rate;
        }
      },
    };
  } catch {
    return null;
  }
}

function needsAnyUnlock(): boolean {
  if (!sharedAudioCtx || !sharedAudioPrimed || isContextInactive(sharedAudioCtx)) {
    return true;
  }
  if (!htmlAudioPrimed) return true;
  for (const ctx of managedContexts) {
    if (isContextInactive(ctx)) return true;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      if (window.speechSynthesis.paused) return true;
    } catch {
      // Ignore
    }
  }
  return false;
}

export function attachGlobalMobileAudioListeners(): void {
  if (typeof window === 'undefined' || listenersAttached) return;
  listenersAttached = true;

  const handleUserGesture = () => {
    if (activeRecordingSessions > 0) return;
    if (needsAnyUnlock()) {
      unlockMobileAudio();
    }
  };

  // Keep listeners permanently attached (lightweight fast-path check) so returning
  // from iOS lock screen, background tab, phone calls, or microphone usage always
  // recovers audio cleanly on the very next tap.
  window.addEventListener('touchstart', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('touchend', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('pointerdown', handleUserGesture, { capture: true, passive: true });
  window.addEventListener('click', handleUserGesture, true);
  window.addEventListener('keydown', handleUserGesture, true);

  const handleForeground = () => {
    if (document.visibilityState && document.visibilityState !== 'visible') return;
    if (activeRecordingSessions > 0) return;
    ensureAudioSessionPlayback();
    if (sharedAudioCtx && isContextInactive(sharedAudioCtx)) {
      void sharedAudioCtx.resume().catch(() => undefined);
    }
    managedContexts.forEach((ctx) => {
      if (isContextInactive(ctx)) {
        void ctx.resume().catch(() => undefined);
      }
    });
    if ('speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore
      }
    }
  };

  document.addEventListener('visibilitychange', handleForeground);
  window.addEventListener('pageshow', handleForeground);
}

attachGlobalMobileAudioListeners();
