import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const CACHE_VERSION_TAG = 'z-secure-v2';

function purgeLegacyPwaCaches(): void {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  void window.caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith('workbox-precache') && !key.includes(CACHE_VERSION_TAG)) ||
              key === 'z-secure-google-fonts' ||
              key === 'z-secure-gstatic-fonts'
          )
          .map((legacyKey) => window.caches.delete(legacyKey))
      )
    )
    .catch(() => {
      // Ignore storage access errors in private browsing modes
    });
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  purgeLegacyPwaCaches();

  const hadController = Boolean(navigator.serviceWorker.controller);
  let hasReloadedForUpdate = false;
  const loadTimestamp = Date.now();

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only auto-reload once right after initial boot when replacing an older cached SW bundle
    if (!hadController || hasReloadedForUpdate) return;
    if (Date.now() - loadTimestamp > 15_000) return;
    hasReloadedForUpdate = true;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      void registration.update();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void registration.update();
        }
      });
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
