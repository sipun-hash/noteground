import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import './index.css'
import './services/pdfLaunchHandler'
import App from './App.jsx'
import SwUpdateToast from './components/SwUpdateToast.jsx'
import { swUpdater } from './services/swUpdater.js'
import { initPwaAppBehavior } from './utils/pwaAppBehavior.js'

initPwaAppBehavior()

createRoot(document.getElementById('root')).render(
  <HelmetProvider>
    <App />
    <SwUpdateToast />
  </HelmetProvider>
)

// Recover cleanly once per tab session if a dynamic chunk fails to preload after deploy/HMR
window.addEventListener('vite:preloadError', () => {
  try {
    const key = 'ng_preload_reload_once';
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1');
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Register Service Worker only in production; in Vite dev, unregister any stale SW so reloads never serve cached dev HTML/modules
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((reg) => reg.unregister());
      }).catch(() => { });
      if (typeof caches !== 'undefined') {
        caches.keys().then((keys) => {
          keys.forEach((key) => {
            if (key.startsWith('noteground-')) caches.delete(key);
          });
        }).catch(() => { });
      }
      return;
    }

    navigator.serviceWorker.register('/sw.js').then(
      (registration) => {
        console.log('[PWA] Service Worker registered successfully:', registration.scope);
        swUpdater.attachRegistration(registration);

        // Pre-cache bundled local PDF.js worker during browser idle so PDF tools work offline
        const scheduleIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 2500));
        scheduleIdle(() => {
          import('pdfjs-dist/build/pdf.worker.min.mjs?url')
            .then((mod) => {
              const workerUrl = mod?.default;
              const target = registration.active || navigator.serviceWorker.controller;
              if (workerUrl && target) {
                target.postMessage({ type: 'PRECACHE_URLS', urls: [workerUrl] });
              }
            })
            .catch(() => {});
        });

        // Throttled background update check when returning to the mobile PWA
        let lastCheckAt = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && Date.now() - lastCheckAt > 15 * 60 * 1000) {
            lastCheckAt = Date.now();
            swUpdater.checkForUpdates();
          }
        });
      },
      (err) => {
        console.warn('[PWA] Service Worker registration failed:', err);
      }
    );
  });
}

