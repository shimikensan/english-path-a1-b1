import canvasConfetti from 'canvas-confetti';

export type ConfettiOptions = canvasConfetti.Options;

let mainThreadLauncher: canvasConfetti.CreateTypes | null = null;

function getLauncher(): canvasConfetti.CreateTypes | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  if (!mainThreadLauncher) {
    // Explicitly disable OffscreenCanvas Web Worker to avoid
    // `TypeError: canvas.getBoundingClientRect is not a function` inside canvas-confetti worker blobs.
    mainThreadLauncher = canvasConfetti.create(undefined, {
      resize: true,
      useWorker: false,
    });
  }
  return mainThreadLauncher;
}

export function safeConfetti(options?: ConfettiOptions): Promise<null> | null {
  try {
    const launcher = getLauncher();
    if (!launcher) return null;
    const result = launcher({
      disableForReducedMotion: true,
      ...options,
    });
    if (result && typeof result.catch === 'function') {
      return result.catch(() => null);
    }
    return null;
  } catch {
    return null;
  }
}

export default safeConfetti;
