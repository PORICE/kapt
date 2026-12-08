import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { getFirestore, doc, getDoc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const SCOPES = ['https://www.googleapis.com/auth/calendar.events'];

const googleCalendarProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => googleCalendarProvider.addScope(scope));
googleCalendarProvider.setCustomParameters({ prompt: 'consent' });

// Strict in-memory token cache (never stored in localStorage/sessionStorage)
let cachedGoogleCalendarToken: string | null = null;
let isConnectingCalendar = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isConnectingCalendar) {
    cachedGoogleCalendarToken = null;
  }
});

export function getGoogleCalendarToken(): string | null {
  return cachedGoogleCalendarToken;
}

export function clearGoogleCalendarToken(): void {
  cachedGoogleCalendarToken = null;
}

export async function connectGoogleCalendar(): Promise<{
  email: string;
  accessToken: string;
}> {
  isConnectingCalendar = true;
  try {
    const result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, googleCalendarProvider)
      : await signInWithPopup(auth, googleCalendarProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Calendar permission did not return an access token.');
    }
    cachedGoogleCalendarToken = credential.accessToken;
    return {
      email: result.user.email || '',
      accessToken: credential.accessToken,
    };
  } finally {
    isConnectingCalendar = false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('failed to get document')) {
    console.warn('Firestore network offline/unavailable. Continuing in offline mode.');
    return;
  }
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    const timeout = new Promise<boolean>((_, reject) =>
      setTimeout(() => reject(new Error('connection timeout')), 1200)
    );
    const check = getDoc(doc(db, 'test', 'connection')).then(() => true);
    return await Promise.race([check, timeout]);
  } catch (error) {
    return false;
  }
}
