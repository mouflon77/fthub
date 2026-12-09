import type { App } from 'firebase-admin/app';
import type { Firestore } from 'firebase-admin/firestore';

/**
 * Dedicated Sidekick Firebase project — non-personal app data only.
 * Personal identity stays on OCB Website (gen-lang-client-0260773661).
 */
const APP_NAME = 'fth-sidekick-app-admin';
const PROJECT_ID =
  process.env.SIDEKICK_APP_FIREBASE_PROJECT_ID?.trim() || 'sidekick-app-data';
const DATABASE_ID =
  process.env.SIDEKICK_APP_FIRESTORE_DATABASE?.trim() || '(default)';

function parseServiceAccount(raw: string, envName: string) {
  try {
    let parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    return parsed as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
  } catch {
    throw new Error(`${envName} must be valid JSON`);
  }
}

function resolveServiceAccount() {
  const inline = process.env.SIDEKICK_APP_FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  if (inline) {
    return parseServiceAccount(inline, 'SIDEKICK_APP_FIREBASE_SERVICE_ACCOUNT_JSON');
  }
  return null;
}

export function getSidekickAppProjectId() {
  return PROJECT_ID;
}

export function getSidekickAppDatabaseId() {
  return DATABASE_ID;
}

export async function getSidekickAppAdminApp(): Promise<App> {
  const { cert, getApps, initializeApp } = await import('firebase-admin/app');
  const existing = getApps().find((app) => app.name === APP_NAME);
  if (existing) return existing;

  const serviceAccount = resolveServiceAccount();
  if (!serviceAccount?.client_email || !serviceAccount.private_key) {
    throw new Error(
      'Sidekick app DB Admin is not configured (SIDEKICK_APP_FIREBASE_SERVICE_ACCOUNT_JSON for project sidekick-app-data)',
    );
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

export async function getSidekickAppDb(): Promise<Firestore> {
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = await getSidekickAppAdminApp();
  return DATABASE_ID === '(default)' ? getFirestore(app) : getFirestore(app, DATABASE_ID);
}
