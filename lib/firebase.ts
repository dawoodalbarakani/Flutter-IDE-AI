import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    cachedDb = getFirestore(getFirebaseApp(), firebaseConfig.firestoreDatabaseId);
  }
  return cachedDb;
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function testFirestoreConnection(): Promise<{ ok: boolean; offline: boolean; error?: string }> {
  if (typeof window === 'undefined') {
    return { ok: true, offline: false };
  }
  try {
    await getDocFromServer(doc(getFirebaseDb(), 'test', 'connection'));
    return { ok: true, offline: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const offline = message.toLowerCase().includes('client is offline');
    if (offline) {
      console.error('Firebase Firestore configuration check failed: client is offline.');
    }
    return { ok: !offline, offline, error: message };
  }
}
