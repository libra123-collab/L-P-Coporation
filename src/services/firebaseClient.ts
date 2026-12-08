import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User as FirebaseAuthUser,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserRoleCode } from '../utils/heroData';
import {
  AuthProviderId,
  ClientPlatform,
  FirebaseHealthInfo,
  buildValidatedMobileRecordPayload,
  buildValidatedMobileUserPayload,
  sanitizeFirebaseDocId,
} from '../utils/storageRouting';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
  path: string | null,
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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export async function checkFirebaseConnection(): Promise<FirebaseHealthInfo> {
  const startedAt = performance.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    return {
      configured: true,
      connected: true,
      status: 'connected',
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      latencyMs,
      signedInEmail: auth.currentUser?.email ?? null,
      message: `Connected to Firestore (${firebaseConfig.projectId}) in ${latencyMs}ms.`,
    };
  } catch (error) {
    const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
    const rawMsg = error instanceof Error ? error.message : String(error);
    const isOffline = rawMsg.toLowerCase().includes('offline');
    return {
      configured: Boolean(firebaseConfig.projectId && firebaseConfig.apiKey),
      connected: false,
      status: isOffline ? 'offline' : 'error',
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      latencyMs,
      signedInEmail: auth.currentUser?.email ?? null,
      message: isOffline
        ? 'Firebase client is currently offline or unreachable.'
        : `Firebase check error: ${rawMsg}`,
    };
  }
}

export async function signInWithGoogleFirebase(): Promise<{
  uid: string;
  name: string;
  email: string;
  emailVerified: boolean;
  idToken: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const fbUser = result.user;
  const email = fbUser.email?.trim() ?? '';
  if (!email || !fbUser.emailVerified) {
    throw new Error('Google account did not return a verified email address.');
  }
  const idToken = await fbUser.getIdToken();
  const fallbackName = email.split('@')[0] || 'Astra Creator';
  return {
    uid: fbUser.uid,
    name: fbUser.displayName?.trim() || fallbackName,
    email,
    emailVerified: fbUser.emailVerified,
    idToken,
  };
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await signOut(auth);
  }
}

export function subscribeFirebaseAuth(
  callback: (user: FirebaseAuthUser | null) => void,
): () => void {
  return onAuthStateChanged(auth, callback);
}

/**
 * @deprecated Legacy Firestore profile write helper (zero active callsites).
 * Operational user/workspace records now persist in unified MongoDB via /api/auth/session.
 * Preserved only until Firestore archival/removal is confirmed by project owner.
 */
export async function saveUserProfileToFirestore(input: {
  name: string;
  email: string;
  role: UserRoleCode;
  provider: AuthProviderId;
  platform: ClientPlatform;
}): Promise<{ saved: boolean; message: string; uid: string | null }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return {
      saved: false,
      uid: null,
      message:
        'Firebase Auth session (verified Google account) is required for Firestore writes.',
    };
  }

  const sanitized = buildValidatedMobileUserPayload({
    uid: currentUser.uid,
    name: input.name,
    email: currentUser.email || input.email || '',
    role: input.role,
    provider: input.provider,
    platform: input.platform,
  });

  const docPath = `users/${sanitized.uid}`;
  const ref = doc(db, 'users', sanitized.uid);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: sanitized.name,
        provider: sanitized.provider,
        platform: sanitized.platform,
        storageEngine: sanitized.storageEngine,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      saved: true,
      uid: sanitized.uid,
      message: `Saved user profile (${sanitized.email}) to Firebase Firestore (${docPath}).`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

/**
 * @deprecated Legacy Firestore workspace record helper (zero active callsites).
 * Operational records now persist in unified MongoDB via /api/records.
 * Preserved only until Firestore archival/removal is confirmed by project owner.
 */
export async function saveWorkspaceRecordToFirestore(input: {
  recordId: string;
  moduleId: string;
  code: string;
  title: string;
  subtitle: string;
  metricValue: string;
  status: 'pending' | 'in_progress' | 'completed' | 'alert';
  assignedRole?: UserRoleCode;
  platform: ClientPlatform;
}): Promise<{ saved: boolean; message: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return {
      saved: false,
      message: 'Verified Google Firebase session is required to write to Firebase Firestore.',
    };
  }

  const ownerId = sanitizeFirebaseDocId(currentUser.uid);
  const safeRecordId = sanitizeFirebaseDocId(input.recordId);
  const docPath = `users/${ownerId}/records/${safeRecordId}`;
  const ref = doc(db, 'users', ownerId, 'records', safeRecordId);

  const payload = buildValidatedMobileRecordPayload({
    ownerId,
    moduleId: input.moduleId,
    code: input.code,
    title: input.title,
    subtitle: input.subtitle,
    metricValue: input.metricValue,
    status: input.status,
    assignedRole: input.assignedRole,
    platform: input.platform,
  });

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: payload.status,
        metricValue: payload.metricValue,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      saved: true,
      message: `Synced record ${payload.code} to Firebase Firestore (${docPath}).`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}
