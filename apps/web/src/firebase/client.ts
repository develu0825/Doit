import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

const env = import.meta.env;
const projectId = env.VITE_FB_PROJECT_ID || 'demo-doit';

export const useEmulators = env.DEV && env.VITE_USE_EMULATORS !== 'false';

export const app = initializeApp({
  apiKey: env.VITE_FB_API_KEY || 'demo-key',
  authDomain: env.VITE_FB_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  databaseURL: env.VITE_FB_DATABASE_URL || `https://${projectId}-default-rtdb.firebaseio.com`,
  appId: env.VITE_FB_APP_ID || 'demo-app',
});

export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);
export const functions = getFunctions(app, 'asia-northeast3');

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectDatabaseEmulator(rtdb, '127.0.0.1', 9000);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}

export const callPing = httpsCallable<void, { ok: boolean; uid: string | null; serverTime: number; sampleLevel: number }>(
  functions,
  'ping',
);
