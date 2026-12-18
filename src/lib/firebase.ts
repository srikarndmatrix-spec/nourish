import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function buildFirestoreErrorInfo(
  err: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const current = auth.currentUser;
  const providers =
    current?.providerData?.map((entry) => ({
      providerId: entry.providerId,
      email: entry.email,
    })) ?? [];

  return {
    error: err instanceof Error ? err.message : String(err),
    operationType,
    path,
    authInfo: {
      userId: current?.uid ?? null,
      email: current?.email ?? null,
      emailVerified: current?.emailVerified ?? null,
      isAnonymous: current?.isAnonymous ?? null,
      tenantId: current?.tenantId ?? null,
      providerInfo: providers,
    },
  };
}

export function handleFirestoreError(
  err: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const payload = JSON.stringify(buildFirestoreErrorInfo(err, operationType, path));
  console.error('Firestore Error:', payload);
  throw new Error(payload);
}

let connectionChecked = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (err) {
    if (err instanceof Error && err.message.includes('the client is offline')) {
      console.error('Unable to reach Firestore. Verify your Firebase configuration.');
    }
  }
}
