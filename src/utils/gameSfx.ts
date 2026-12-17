// Synthesized Web Audio API sound effects for vocabulary mini-games.
import { runWithRunningAudioContext } from './mobileAudio';

let sfxMuted = false;

export function setGameSfxMuted(muted: boolean): void {
  sfxMuted = muted;
}

export function isGameSfxMuted(): boolean {
  return sfxMuted;
}

function playTone(
  freq: number,
  durationSec: number,
  options?: {
    type?: OscillatorType;
    gain?: number;
    delaySec?: number;
    endFreq?: number;
  }
): void {
  if (sfxMuted) return;
  runWithRunningAudioContext((ctx) => {
    const start = ctx.currentTime + (options?.delaySec ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = options?.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (options?.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(options.endFreq, start + durationSec);
    }

    const peak = options?.gain ?? 0.12;
    gainNode.gain.setValueAtTime(0.0001, start);
    gainNode.gain.exponentialRampToValueAtTime(peak, start + 0.015);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  });
}

export function playTileClick(): void {
  playTone(540, 0.06, { type: 'triangle', gain: 0.08, endFreq: 680 });
}

export function playCorrectChime(): void {
  playTone(523.25, 0.13, { type: 'triangle', gain: 0.12, delaySec: 0 });
  playTone(659.25, 0.14, { type: 'triangle', gain: 0.12, delaySec: 0.07 });
  playTone(783.99, 0.22, { type: 'sine', gain: 0.14, delaySec: 0.14 });
}

export function playGoldClink(): void {
  playTone(987.77, 0.09, { type: 'sine', gain: 0.12, delaySec: 0 });
  playTone(1318.51, 0.24, { type: 'triangle', gain: 0.14, delaySec: 0.06 });
}

export function playHookLaunch(): void {
  playTone(360, 0.14, { type: 'sawtooth', gain: 0.05, endFreq: 190 });
}

export function playWrongBuzz(): void {
  playTone(210, 0.16, { type: 'sawtooth', gain: 0.07, endFreq: 145 });
  playTone(150, 0.18, { type: 'triangle', gain: 0.08, delaySec: 0.08, endFreq: 120 });
}

export function playLevelFanfare(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, idx) => {
    playTone(n, 0.24, { type: 'triangle', gain: 0.13, delaySec: idx * 0.09 });
  });
}

export function playAircraftFlyby(): void {
  // Jet/rotor Doppler sweep followed by celebratory triad
  playTone(180, 0.55, { type: 'sawtooth', gain: 0.055, delaySec: 0, endFreq: 520 });
  playTone(520, 0.65, { type: 'triangle', gain: 0.05, delaySec: 0.5, endFreq: 160 });
  playTone(587.33, 0.22, { type: 'triangle', gain: 0.12, delaySec: 0.18 });
  playTone(739.99, 0.22, { type: 'triangle', gain: 0.12, delaySec: 0.28 });
  playTone(880.0, 0.28, { type: 'sine', gain: 0.14, delaySec: 0.38 });
  playTone(1174.66, 0.38, { type: 'sine', gain: 0.14, delaySec: 0.48 });
}

export function playGemCascade(): void {
  const sparkleNotes = [880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  sparkleNotes.forEach((freq, idx) => {
    playTone(freq, 0.16, {
      type: idx % 2 === 0 ? 'sine' : 'triangle',
      gain: 0.075,
      delaySec: 0.48 + idx * 0.065,
      endFreq: freq * 1.04,
    });
  });
}

export function playDiceClack(intensity = 1, delaySec = 0): void {
  if (sfxMuted) return;
  runWithRunningAudioContext((ctx) => {
    const clamped = Math.max(0.2, Math.min(1.2, intensity));
    const start = ctx.currentTime + Math.max(0, delaySec);

    // Short wood-ivory transient click
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 260 + Math.random() * 140;
    osc.frequency.setValueAtTime(baseFreq * 1.7, start);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, start + 0.045);

    oscGain.gain.setValueAtTime(0.0001, start);
    oscGain.gain.exponentialRampToValueAtTime(0.11 * clamped, start + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.052);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.06);

    // Crisp filtered noise tap for felt/wood impact
    const sampleRate = ctx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * 0.035));
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450 + Math.random() * 450, start);
    filter.Q.setValueAtTime(2.2, start);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.14 * clamped, start);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.034);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(start);
    noise.stop(start + 0.04);
  });
}

export function playDiceShakeRattle(): void {
  // Rapid cup/hand rattle before launching the die
  const taps = [0, 0.075, 0.145, 0.22, 0.305];
  taps.forEach((delay, idx) => {
    playDiceClack(0.45 + idx * 0.08, delay);
  });
}

export function playFireworkBurst(delaySec = 0): void {
  if (sfxMuted) return;
  runWithRunningAudioContext((ctx) => {
    const t0 = ctx.currentTime + Math.max(0, delaySec);

    // 1. Rising rocket whistle (0.00 -> 0.24s)
    const whistle = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(360 + Math.random() * 110, t0);
    whistle.frequency.exponentialRampToValueAtTime(1250 + Math.random() * 320, t0 + 0.23);
    whistleGain.gain.setValueAtTime(0.0001, t0);
    whistleGain.gain.exponentialRampToValueAtTime(0.04, t0 + 0.05);
    whistleGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    whistle.connect(whistleGain);
    whistleGain.connect(ctx.destination);
    whistle.start(t0);
    whistle.stop(t0 + 0.25);

    const popTime = t0 + 0.22;

    // 2. Aerial shell boom (low-mid thump)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(145, popTime);
    boom.frequency.exponentialRampToValueAtTime(38, popTime + 0.26);
    boomGain.gain.setValueAtTime(0.0001, popTime);
    boomGain.gain.exponentialRampToValueAtTime(0.18, popTime + 0.012);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, popTime + 0.28);
    boom.connect(boomGain);
    boomGain.connect(ctx.destination);
    boom.start(popTime);
    boom.stop(popTime + 0.3);

    // 3. Burst noise bloom + crackling shimmer
    const sampleRate = ctx.sampleRate;
    const burstLen = Math.max(1, Math.floor(sampleRate * 0.45));
    const buffer = ctx.createBuffer(1, burstLen, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < burstLen; i++) {
      const env = Math.exp(-i / (burstLen * 0.24));
      const crackle = Math.random() > 0.965 ? 1.8 : 0.7;
      data[i] = (Math.random() * 2 - 1) * env * crackle;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100 + Math.random() * 500, popTime);
    filter.frequency.exponentialRampToValueAtTime(420, popTime + 0.42);
    filter.Q.setValueAtTime(0.9, popTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, popTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.16, popTime + 0.015);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, popTime + 0.44);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(popTime);
    noise.stop(popTime + 0.46);

    // 4. Sparkling high star chimes after explosion
    const sparkleFreqs = [1760, 2093, 2637, 3136];
    sparkleFreqs.forEach((f, idx) => {
      const sStart = popTime + 0.05 + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + Math.random() * 90, sStart);
      g.gain.setValueAtTime(0.0001, sStart);
      g.gain.exponentialRampToValueAtTime(0.032, sStart + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, sStart + 0.14);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(sStart);
      osc.stop(sStart + 0.16);
    });
  });
}

export function playArenaVictoryFanfare(): void {
  if (sfxMuted) return;

  // Heroic Aviation Champion Trumpet Fanfare (C5 - E5 - G5 - C6 - G5 - C6!)
  const melody: { freq: number; delay: number; dur: number; gain: number }[] = [
    { freq: 523.25, delay: 0.0, dur: 0.16, gain: 0.13 },   // C5
    { freq: 659.25, delay: 0.12, dur: 0.16, gain: 0.13 },  // E5
    { freq: 783.99, delay: 0.24, dur: 0.18, gain: 0.14 },  // G5
    { freq: 1046.5, delay: 0.38, dur: 0.32, gain: 0.16 },  // C6
    { freq: 783.99, delay: 0.66, dur: 0.15, gain: 0.12 },  // G5
    { freq: 1046.5, delay: 0.80, dur: 0.68, gain: 0.17 },  // C6 held
    { freq: 1318.51, delay: 0.82, dur: 0.66, gain: 0.11 }, // E6 harmony
    { freq: 1567.98, delay: 0.84, dur: 0.64, gain: 0.09 }, // G6 shimmer
  ];

  melody.forEach((n) => {
    playTone(n.freq, n.dur, { type: 'triangle', gain: n.gain, delaySec: n.delay });
    // Warm brass harmonic layer
    playTone(n.freq * 0.5, n.dur * 0.9, {
      type: 'sawtooth',
      gain: n.gain * 0.28,
      delaySec: n.delay,
    });
  });

  // Synchronized multi-shell aerial fireworks audio salvo
  playFireworkBurst(0.15);
  playFireworkBurst(0.62);
  playFireworkBurst(1.18);
  playFireworkBurst(1.78);
  playFireworkBurst(2.42);

  // Sparkling gem prize cascade
  playGemCascade();
}

