import { createRoot } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import './index.css'
import './services/pdfLaunchHandler'
import App from './App.jsx'
import SwUpdateToast from './components/SwUpdateToast.jsx'
import { swUpdater } from './services/swUpdater.js'

createRoot(document.getElementById('root')).render(
    <HelmetProvider>
        <App />
        <SwUpdateToast />
    </HelmetProvider>
)

// Register Service Worker and wire interactive PWA update detection
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then(
      (registration) => {
        console.log('[PWA] Service Worker registered successfully:', registration.scope);
        swUpdater.attachRegistration(registration);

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

