import { Howl, Howler } from 'howler';
import { isCockpitAudioEnabled } from './cockpitAudio';

const SAMPLE_RATE = 44100;

/**
 * Encodes a mono Float32 PCM sample buffer [-1, 1] into a standard 16-bit PCM WAV data URI
 * so Howler.js plays crisp, zero-latency studio-grade chimes reliably offline and in iframes.
 */
function encodeWavDataUri(samples: Float32Array, sampleRate = SAMPLE_RATE): string {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return `data:audio/wav;base64,${window.btoa(binary)}`;
}

/**
 * Adds a crystalline metallic "ting!" bell strike with realistic inharmonic shimmer overtones.
 */
function addCrystalTing(
  out: Float32Array,
  startSec: number,
  fundamentalHz: number,
  durationSec: number,
  amplitude: number
): void {
  const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
  const endIdx = Math.min(out.length, Math.floor((startSec + durationSec) * SAMPLE_RATE));
  // Bell harmonic ratios (fundamental, octave, bright crystal fifth/shimmer, metallic ping)
  const partials = [
    { ratio: 1.0, weight: 1.0, decay: 6.2 },
    { ratio: 2.0, weight: 0.52, decay: 8.8 },
    { ratio: 2.756, weight: 0.24, decay: 13.5 },
    { ratio: 4.02, weight: 0.16, decay: 18.0 },
    { ratio: 5.4, weight: 0.08, decay: 24.0 },
  ];

  for (let i = startIdx; i < endIdx; i++) {
    const t = (i - startIdx) / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.0035);
    let sample = 0;
    for (const p of partials) {
      const env = Math.exp(-t * p.decay);
      sample += Math.sin(2 * Math.PI * fundamentalHz * p.ratio * t) * p.weight * env;
    }
    // Tiny bright metallic click transient on strike
    const click = t < 0.006 ? Math.sin(2 * Math.PI * fundamentalHz * 6.5 * t) * (1 - t / 0.006) * 0.14 : 0;
    out[i] += (sample * 0.55 + click) * attack * amplitude;
  }
}

/**
 * Generates crisp celebratory "ting-ting!" crystal bell / coin sound for winning Gems (100–400 Ngọc).
 */
function buildGemTingTingWav(): string {
  const durationSec = 1.05;
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * durationSec));

  // Classic joyful bright "TING — TING!" (B5 -> E6 sparkling interval)
  addCrystalTing(samples, 0.01, 987.77, 0.48, 0.56); // Ting 1 (B5)
  addCrystalTing(samples, 0.165, 1318.51, 0.82, 0.68); // Ting 2 (E6 — bright ring-out)
  addCrystalTing(samples, 0.17, 2637.02, 0.52, 0.22); // High crystal shimmer

  return encodeWavDataUri(samples);
}

/**
 * Generates lavish celebratory "ting-ting-TING!" cascade for big Gem prizes (500–1.000 Ngọc).
 */
function buildJackpotTingTingWav(): string {
  const durationSec = 1.45;
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * durationSec));

  addCrystalTing(samples, 0.01, 987.77, 0.42, 0.52); // Ting 1 (B5)
  addCrystalTing(samples, 0.14, 1318.51, 0.48, 0.58); // Ting 2 (E6)
  addCrystalTing(samples, 0.27, 1661.22, 0.56, 0.62); // Ting 3 (G#6)
  addCrystalTing(samples, 0.41, 1975.53, 0.96, 0.72); // Grand TING! (B6)
  addCrystalTing(samples, 0.42, 1318.51, 0.86, 0.34); // Rich chord body (E6)
  addCrystalTing(samples, 0.58, 2637.02, 0.72, 0.24); // Sparkle tail (E7)

  return encodeWavDataUri(samples);
}

/**
 * Generates upbeat double-chime for winning +2 or +3 extra spins.
 */
function buildExtraSpinBellWav(): string {
  const durationSec = 0.95;
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * durationSec));

  addCrystalTing(samples, 0.01, 880.0, 0.36, 0.48); // A5
  addCrystalTing(samples, 0.13, 1108.73, 0.42, 0.54); // C#6
  addCrystalTing(samples, 0.25, 1318.51, 0.64, 0.62); // E6

  return encodeWavDataUri(samples);
}

/**
 * Generates a gentle, warm disappointed descending "wah-wah..." tone
 * for landing on "Chúc may mắn lần sau" (soft, playful, never harsh).
 */
function buildTryAgainDisappointedWav(): string {
  const durationSec = 1.05;
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * durationSec));

  const notes = [
    { start: 0.02, dur: 0.22, startHz: 392.0, endHz: 378.0, amp: 0.32 }, // G4
    { start: 0.25, dur: 0.22, startHz: 369.99, endHz: 356.0, amp: 0.3 }, // F#4
    { start: 0.48, dur: 0.52, startHz: 349.23, endHz: 311.13, amp: 0.34 }, // F4 -> Eb4 gentle sigh droop
  ];

  for (const n of notes) {
    const startIdx = Math.floor(n.start * SAMPLE_RATE);
    const endIdx = Math.min(samples.length, Math.floor((n.start + n.dur) * SAMPLE_RATE));
    let phase = 0;

    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / SAMPLE_RATE;
      const progress = t / n.dur;
      // Smooth pitch droop + subtle expressive vibrato on final note
      const baseHz = n.startHz + (n.endHz - n.startHz) * Math.pow(progress, 1.35);
      const vibrato = n.dur > 0.35 ? Math.sin(2 * Math.PI * 5.2 * t) * 3.5 * progress : 0;
      const freq = baseHz + vibrato;
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;

      // Soft warm muted horn/woodwind envelope (smooth attack & gentle release)
      const attack = Math.min(1, t / 0.025);
      const release = progress > 0.6 ? Math.max(0, 1 - (progress - 0.6) / 0.4) : 1;
      const env = attack * release * Math.exp(-t * 1.4);

      // Warm mellow waveform (fundamental + soft 2nd & subtle 3rd harmonic)
      const wave =
        Math.sin(phase) * 0.72 +
        Math.sin(phase * 2) * 0.22 +
        Math.sin(phase * 3) * 0.06;

      samples[i] += wave * env * n.amp;
    }
  }

  return encodeWavDataUri(samples);
}

interface WheelSoundBank {
  gemTingTing: Howl;
  jackpotTingTing: Howl;
  extraSpinBell: Howl;
  tryAgainDisappointed: Howl;
}

let cachedSoundBank: WheelSoundBank | null = null;

function getWheelSoundBank(): WheelSoundBank | null {
  if (typeof window === 'undefined') return null;
  if (cachedSoundBank) return cachedSoundBank;

  try {
    cachedSoundBank = {
      gemTingTing: new Howl({
        src: [buildGemTingTingWav()],
        format: ['wav'],
        volume: 0.85,
        preload: true,
      }),
      jackpotTingTing: new Howl({
        src: [buildJackpotTingTingWav()],
        format: ['wav'],
        volume: 0.92,
        preload: true,
      }),
      extraSpinBell: new Howl({
        src: [buildExtraSpinBellWav()],
        format: ['wav'],
        volume: 0.82,
        preload: true,
      }),
      tryAgainDisappointed: new Howl({
        src: [buildTryAgainDisappointedWav()],
        format: ['wav'],
        volume: 0.78,
        preload: true,
      }),
    };
    return cachedSoundBank;
  } catch {
    return null;
  }
}

/**
 * Unlocks & preloads Howler.js sound bank on user gesture (e.g. clicking QUAY).
 */
export function prepareLuckyWheelSoundLib(): void {
  if (typeof window === 'undefined') return;
  try {
    Howler.mute(!isCockpitAudioEnabled());
    if (Howler.ctx && Howler.ctx.state === 'suspended') {
      void Howler.ctx.resume().catch(() => {});
    }
    getWheelSoundBank();
  } catch {
    // Never block spin interaction if audio init fails
  }
}

/**
 * Plays crisp celebratory "ting-ting!" sound via Howler.js when landing on a Gem prize.
 */
export function playLuckyWheelGemTingTing(gemsAmount: number): void {
  if (!isCockpitAudioEnabled()) return;
  Howler.mute(false);
  const bank = getWheelSoundBank();
  if (!bank) return;

  try {
    if (gemsAmount >= 500) {
      bank.jackpotTingTing.stop();
      bank.jackpotTingTing.play();
    } else {
      bank.gemTingTing.stop();
      bank.gemTingTing.play();
    }
  } catch {
    // Ignore playback errors
  }
}

/**
 * Plays upbeat extra-spin bell via Howler.js when landing on +2 or +3 turns.
 */
export function playLuckyWheelExtraSpinBell(): void {
  if (!isCockpitAudioEnabled()) return;
  Howler.mute(false);
  const bank = getWheelSoundBank();
  if (!bank) return;

  try {
    bank.extraSpinBell.stop();
    bank.extraSpinBell.play();
  } catch {
    // Ignore playback errors
  }
}

/**
 * Plays a gentle, expressive disappointed descending tone via Howler.js
 * when landing on "Chúc may mắn lần sau".
 */
export function playLuckyWheelDisappointedSfx(): void {
  if (!isCockpitAudioEnabled()) return;
  Howler.mute(false);
  const bank = getWheelSoundBank();
  if (!bank) return;

  try {
    bank.tryAgainDisappointed.stop();
    bank.tryAgainDisappointed.play();
  } catch {
    // Ignore playback errors
  }
}

/**
 * Synchronizes Howler.js mute state whenever user toggles cockpit audio on/off.
 */
export function syncLuckyWheelHowlerMute(audioEnabled: boolean): void {
  try {
    Howler.mute(!audioEnabled);
  } catch {
    // Ignore
  }
}
