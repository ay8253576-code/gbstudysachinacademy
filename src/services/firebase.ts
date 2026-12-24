import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Silently finish redirect sign-in if the user used the mobile fallback.
getRedirectResult(auth).catch(() => null);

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
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export function subscribeFirebaseAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export function getFirebaseAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code || '');
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const match = msg.match(/\(?(auth\/[a-z0-9-]+)\)?/i);
  return match ? match[1].toLowerCase() : '';
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = getFirebaseAuthErrorCode(error);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/network-request-failed':
      return 'Network request failed. Please check your internet connection, turn off any AdBlocker / VPN / Private DNS / Brave Shields that may block firebaseapp.com or googleapis.com, or try opening this page directly in Chrome and using Redirect Login.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google login popup. Please allow popups for this site or tap "Try Redirect Login" below.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google login popup was closed before completing sign-in. Please try again.';
    case 'auth/unauthorized-domain':
      return `This domain (${host || 'current site'}) is not authorized for Google Sign-In. Please open the app from its authorized AI Studio link or add this domain in Firebase Auth settings.`;
    case 'auth/internal-error':
      return 'Google login encountered a temporary error. Please refresh and try again.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage/cookies are disabled. Please enable cookies or open in normal (non-incognito) Chrome.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Google sign-in failed. Please try again.';
  }
}

export async function signInCloudSyncWithGoogle(): Promise<User> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('You appear to be offline.') as Error & { code: string };
    err.code = 'auth/network-request-failed';
    throw err;
  }
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInCloudSyncWithRedirect(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const err = new Error('You appear to be offline.') as Error & { code: string };
    err.code = 'auth/network-request-failed';
    throw err;
  }
  await signInWithRedirect(auth, googleProvider);
}

export async function signOutCloudSync(): Promise<void> {
  await signOut(auth);
}

export function isFirebaseAdminUser(user: User | null): boolean {
  return Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === 'gbstudy55@gmail.com'
  );
}

export async function checkIsAdminUser(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isFirebaseAdminUser(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}
