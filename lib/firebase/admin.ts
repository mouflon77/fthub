import type { App } from 'firebase-admin/app';

const APP_NAME = 'fth-sidekick-admin';
const PROJECT_ID =
  process.env.SIDEKICK_FIREBASE_PROJECT_ID?.trim() ||
  process.env.NEXT_PUBLIC_SIDEKICK_FIREBASE_PROJECT_ID?.trim() ||
  'gen-lang-client-0260773661';

function parseServiceAccount() {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!inline) return null;
  try {
    let parsed: unknown = JSON.parse(inline);
    // Vercel sometimes stores the value as a JSON-encoded string.
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    return parsed as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON');
  }
}

export async function getFirebaseAdminApp(): Promise<App> {
  const { cert, getApps, initializeApp } = await import('firebase-admin/app');
  const existing = getApps().find((app) => app.name === APP_NAME);
  if (existing) return existing;

  const serviceAccount = parseServiceAccount();
  if (!serviceAccount?.client_email || !serviceAccount.private_key) {
    throw new Error('Firebase Admin is not configured (FIREBASE_SERVICE_ACCOUNT_JSON)');
  }

  return initializeApp(
    {
      credential: cert({
        projectId: serviceAccount.project_id || PROJECT_ID,
        clientEmail: serviceAccount.client_email,
        privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
      }),
      projectId: serviceAccount.project_id || PROJECT_ID,
    },
    APP_NAME,
  );
}

export async function getAdminAuth() {
  const { getAuth } = await import('firebase-admin/auth');
  return getAuth(await getFirebaseAdminApp());
}

export async function getAdminDb() {
  const { getFirestore } = await import('firebase-admin/firestore');
  return getFirestore(await getFirebaseAdminApp());
}

export async function verifyFirebaseIdToken(authorizationHeader: string | null) {
  if (!authorizationHeader?.startsWith('Bearer ')) {
    throw new Error('Missing Bearer token');
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) throw new Error('Missing Bearer token');
  const auth = await getAdminAuth();
  return auth.verifyIdToken(token);
}
