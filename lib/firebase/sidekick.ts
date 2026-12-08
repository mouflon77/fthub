import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

/** OCB Website / Sidekick personal-auth Firebase project. */
export const SIDEKICK_FIREBASE_PROJECT_ID = 'gen-lang-client-0260773661';

const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_API_KEY ??
    'AIzaSyCNCJWLO72UKxeOCjL5VPMCV3QKkzrmQhc',
  authDomain:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_AUTH_DOMAIN ??
    'gen-lang-client-0260773661.firebaseapp.com',
  projectId:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_PROJECT_ID ?? SIDEKICK_FIREBASE_PROJECT_ID,
  storageBucket:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_STORAGE_BUCKET ??
    'gen-lang-client-0260773661.firebasestorage.app',
  messagingSenderId:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_MESSAGING_SENDER_ID ?? '57202821184',
  appId:
    process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_APP_ID ??
    '1:57202821184:web:5bab9d9822be7094b937a5',
  measurementId: process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_MEASUREMENT_ID ?? 'G-DJ5XL32NH3',
};

const APP_NAME = 'fth-sidekick';

export function getSidekickFirebaseApp(): FirebaseApp {
  const existing = getApps().find((app) => app.name === APP_NAME);
  if (existing) return existing;
  return initializeApp(firebaseConfig, APP_NAME);
}

export function getSidekickAuth(): Auth {
  return getAuth(getSidekickFirebaseApp());
}

export function getSidekickDb(): Firestore {
  return getFirestore(getSidekickFirebaseApp());
}
