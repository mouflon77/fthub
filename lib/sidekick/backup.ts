import { getSidekickAppDb } from '@/lib/firebase/sidekick-app-admin';

export const SIDEKICK_BACKUPS_COLLECTION = 'sidekick_backups';
export const MAX_BACKUP_JSON_BYTES = 1_048_576;

export type SidekickBackupDoc = {
  userIdHash: string;
  firebaseUid: string;
  stateBackupJson: string;
  interestTopics: string[];
  platformsConfigured?: string[];
  updatedAt: string;
};

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item || '').trim()).filter(Boolean);
}

export async function getSidekickBackupDoc(firebaseUid: string) {
  const uid = String(firebaseUid || '').trim();
  if (!uid) return null;
  const db = await getSidekickAppDb();
  const snap = await db.collection(SIDEKICK_BACKUPS_COLLECTION).doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() || {};
  const stateBackupJson = String(data.stateBackupJson || '');
  if (!stateBackupJson) return null;
  return {
    userIdHash: String(data.userIdHash || ''),
    firebaseUid: String(data.firebaseUid || uid),
    stateBackupJson,
    interestTopics: asStringArray(data.interestTopics),
    platformsConfigured: asStringArray(data.platformsConfigured),
    updatedAt: String(data.updatedAt || ''),
  } satisfies SidekickBackupDoc;
}

export async function upsertSidekickBackupDoc(params: {
  firebaseUid: string;
  userIdHash?: string;
  stateBackupJson: string;
  interestTopics?: string[];
  platformsConfigured?: string[];
  updatedAt?: string;
}) {
  const uid = String(params.firebaseUid || '').trim();
  if (!uid) throw new Error('firebaseUid is required');

  const stateBackupJson = String(params.stateBackupJson || '');
  if (!stateBackupJson) throw new Error('stateBackupJson is required');
  if (Buffer.byteLength(stateBackupJson, 'utf8') > MAX_BACKUP_JSON_BYTES) {
    throw new Error('Backup exceeds 1MB limit');
  }

  const updatedAt = params.updatedAt || new Date().toISOString();
  const db = await getSidekickAppDb();
  const payload: SidekickBackupDoc = {
    userIdHash: String(params.userIdHash || '').trim(),
    firebaseUid: uid,
    stateBackupJson,
    interestTopics: asStringArray(params.interestTopics),
    platformsConfigured: asStringArray(params.platformsConfigured),
    updatedAt,
  };

  await db.collection(SIDEKICK_BACKUPS_COLLECTION).doc(uid).set(payload, { merge: true });
  return payload;
}

export async function deleteSidekickBackupDoc(firebaseUid: string) {
  const uid = String(firebaseUid || '').trim();
  if (!uid) return false;
  const db = await getSidekickAppDb();
  await db.collection(SIDEKICK_BACKUPS_COLLECTION).doc(uid).delete();
  return true;
}
