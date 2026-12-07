/**
 * Refreshes Service Worker registrations, clears stale runtime/precache entries
 * when online so mobile/PWA users receive the latest deployed bundle, and reloads.
 */
export async function forceAppUpdateAndReload(): Promise<void> {
  if (typeof window === 'undefined') return;

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

  const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
    Promise.race([
      promise.catch(() => null),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms)),
    ]);

  if (isOnline && 'serviceWorker' in navigator) {
    await withTimeout(
      (async () => {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map(async (reg) => {
            try {
              await reg.update();
              if (reg.waiting) {
                reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              }
            } catch {
              // Ignore transient SW update errors
            }
          })
        );
      })(),
      1200
    );
  }

  if (isOnline && 'caches' in window) {
    await withTimeout(
      (async () => {
        const cacheNames = await window.caches.keys();
        await Promise.all(
          cacheNames.map((name) => {
            if (name === 'google-fonts-cache' || name === 'gstatic-fonts-cache') {
              return Promise.resolve(false);
            }
            return window.caches.delete(name);
          })
        );
      })(),
      1000
    );
  }

  window.location.reload();
}
