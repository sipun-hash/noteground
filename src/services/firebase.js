import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";

// ─── Security Note ─────────────────────────────────────────────────────────
// All values are loaded from .env (VITE_ prefix = injected at build time).
// The .env file is listed in .gitignore and must NEVER be committed to Git.
//
// 🔒 Extra protection: Restrict your Firebase API key to your domain:
//    Firebase Console → Project Settings → Your Apps → API key
//    → Application restrictions → HTTP referrers
//    → Add: noteground.in/* and localhost/*
// ──────────────────────────────────────────────────────────────────────────

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Dev-time validation: warn immediately if any variable is missing
if (import.meta.env.DEV) {
  const missing = Object.entries(firebaseConfig)
    .filter(([, v]) => !v)
    .map(([k]) => `VITE_FIREBASE_${k.replace(/([A-Z])/g, '_$1').toUpperCase()}`);
  if (missing.length > 0) {
    console.error(
      `[firebase.js] Missing environment variables:\n  ${missing.join('\n  ')}\n` +
      `Copy .env.example → .env and fill in your values.`
    );
  }
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// ─── Offline Persistence ───────────────────────────────────────────────────
// Caches all Firestore reads to IndexedDB so the app works offline and
// navigating back to previously-visited pages is instant (no re-fetch).
enableIndexedDbPersistence(db).catch((err) => {
    if (err.code === 'failed-precondition') {
        // Multiple tabs open — persistence can only be enabled in one tab at a time.
        // This is expected in dev; safe to ignore.
        console.warn('[firebase] IndexedDB persistence disabled: multiple tabs open.');
    } else if (err.code === 'unimplemented') {
        // Browser doesn't support IndexedDB (e.g. Safari private mode).
        console.warn('[firebase] IndexedDB persistence not supported in this browser.');
    }
});
