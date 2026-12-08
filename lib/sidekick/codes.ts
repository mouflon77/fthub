import { createHash, randomBytes } from 'crypto';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';

export const INVITE_CODES_COLLECTION = 'sidekick_invite_codes';
export const ENTITLEMENTS_COLLECTION = 'sidekick_entitlements';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const DURATION_PRESETS = [7, 14, 30, 60, 90] as const;

export type InviteCodeStatus = 'active' | 'exhausted' | 'revoked';
export type EntitlementStatus = 'active' | 'expired' | 'revoked';

export type InviteRedemption = {
  uid: string;
  email: string;
  redeemedAt: string;
  entitlementExpiresAt: string;
};

/** Admin UI / API shape for Sidekick invite codes. */
export type SidekickInviteCode = {
  id: string;
  codePreview: string;
  codeMasked: string;
  codeLast4: string;
  label: string;
  durationDays: number;
  maxRedemptions: number;
  redeemedCount: number;
  redemptionCount: number;
  status: InviteCodeStatus;
  revoked: boolean;
  createdAt: string;
  createdBy: string;
  revokedAt: string | null;
  redemptions: InviteRedemption[];
};

export type InviteCodeRecord = SidekickInviteCode;

export type EntitlementRecord = {
  uid: string;
  email: string;
  status: EntitlementStatus;
  codeId: string;
  codeMasked: string;
  label: string;
  durationDays: number;
  redeemedAt: string;
  expiresAt: string;
  updatedAt: string;
};

function randomCrockford(length: number) {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CROCKFORD[bytes[i]! % CROCKFORD.length];
  }
  return out;
}

export function normalizeInviteCode(raw: string) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export function formatInviteCode(normalized: string) {
  const body = normalized.replace(/^SK/, '');
  const chunks = body.match(/.{1,4}/g) ?? [];
  return `SK-${chunks.join('-')}`;
}

export function generateInviteCodePlaintext() {
  const body = `${randomCrockford(4)}${randomCrockford(4)}${randomCrockford(4)}`;
  return formatInviteCode(`SK${body}`);
}

export function hashInviteCode(plaintext: string) {
  const normalized = normalizeInviteCode(plaintext);
  return createHash('sha256').update(`sidekick_invite_v1:${normalized}`).digest('hex');
}

export function validateDurationDays(value: unknown) {
  const days = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new Error('durationDays must be an integer between 1 and 365');
  }
  return days;
}

function asIso(value: unknown) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  return null;
}

function computeStatus(data: {
  revokedAt?: unknown;
  redemptionCount?: unknown;
  maxRedemptions?: unknown;
}): InviteCodeStatus {
  if (data.revokedAt) return 'revoked';
  const used = Number(data.redemptionCount || 0);
  const max = Number(data.maxRedemptions || 1);
  if (used >= max) return 'exhausted';
  return 'active';
}

export function serializeInviteCode(id: string, data: Record<string, unknown>): SidekickInviteCode {
  const redemptions = Array.isArray(data.redemptions)
    ? data.redemptions.map((entry) => {
        const item = (entry || {}) as Record<string, unknown>;
        return {
          uid: String(item.uid || ''),
          email: String(item.email || ''),
          redeemedAt: asIso(item.redeemedAt) || '',
          entitlementExpiresAt: asIso(item.entitlementExpiresAt) || '',
        };
      })
    : [];

  const codeLast4 = String(data.codeLast4 || '');
  const codeMasked = String(data.codeMasked || `SK-••••-••••-${codeLast4 || '????'}`);
  const status = computeStatus(data);
  const redemptionCount = Number(data.redemptionCount || 0);

  return {
    id,
    codePreview: codeMasked,
    codeMasked,
    codeLast4,
    label: String(data.label || ''),
    durationDays: Number(data.durationDays || 0),
    maxRedemptions: Number(data.maxRedemptions || 1),
    redeemedCount: redemptionCount,
    redemptionCount,
    status,
    revoked: status === 'revoked',
    createdAt: asIso(data.createdAt) || '',
    createdBy: String(data.createdBy || ''),
    revokedAt: asIso(data.revokedAt),
    redemptions,
  };
}

export function serializeEntitlement(
  uid: string,
  data: Record<string, unknown>,
  markExpired = false,
): EntitlementRecord {
  const expiresAt = asIso(data.expiresAt) || '';
  let status = String(data.status || 'active') as EntitlementStatus;
  if (markExpired || (expiresAt && Date.parse(expiresAt) <= Date.now())) {
    status = status === 'revoked' ? 'revoked' : 'expired';
  }

  return {
    uid,
    email: String(data.email || ''),
    status,
    codeId: String(data.codeId || ''),
    codeMasked: String(data.codeMasked || ''),
    label: String(data.label || ''),
    durationDays: Number(data.durationDays || 0),
    redeemedAt: asIso(data.redeemedAt) || '',
    expiresAt,
    updatedAt: asIso(data.updatedAt) || '',
  };
}

export async function createInviteCodes(params: {
  count: number;
  durationDays: number;
  label: string;
  maxRedemptions: number;
  createdBy: string;
}) {
  const count = Math.min(Math.max(Math.trunc(params.count), 1), 50);
  const durationDays = validateDurationDays(params.durationDays);
  const maxRedemptions = Math.min(Math.max(Math.trunc(params.maxRedemptions || 1), 1), 1000);
  const label = String(params.label || '').trim().slice(0, 80);
  const db = getAdminDb();
  const created: Array<SidekickInviteCode & { plaintext: string; code: string }> = [];

  for (let i = 0; i < count; i += 1) {
    const plaintext = generateInviteCodePlaintext();
    const codeHash = hashInviteCode(plaintext);
    const codeLast4 = normalizeInviteCode(plaintext).slice(-4);
    const ref = db.collection(INVITE_CODES_COLLECTION).doc();
    const nowIso = new Date().toISOString();
    const payload = {
      codeHash,
      codeLast4,
      codeMasked: `SK-••••-••••-${codeLast4}`,
      label,
      durationDays,
      maxRedemptions,
      redemptionCount: 0,
      redemptions: [],
      createdAt: FieldValue.serverTimestamp(),
      createdBy: params.createdBy,
      revokedAt: null,
    };
    await ref.set(payload);
    const record = serializeInviteCode(ref.id, {
      ...payload,
      createdAt: nowIso,
      redemptionCount: 0,
      redemptions: [],
    });
    created.push({ ...record, plaintext, code: plaintext });
  }

  return created;
}

export async function listInviteCodes() {
  const db = getAdminDb();
  const snap = await db.collection(INVITE_CODES_COLLECTION).orderBy('createdAt', 'desc').limit(200).get();
  return snap.docs.map((doc) => serializeInviteCode(doc.id, doc.data() as Record<string, unknown>));
}

export async function revokeInviteCode(id: string) {
  const db = getAdminDb();
  const ref = db.collection(INVITE_CODES_COLLECTION).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new Error('Invite code not found');
  await ref.update({
    revokedAt: FieldValue.serverTimestamp(),
  });
  const next = await ref.get();
  return serializeInviteCode(next.id, (next.data() || {}) as Record<string, unknown>);
}

export async function redeemInviteCode(params: {
  code: string;
  uid: string;
  email: string;
}) {
  const db = getAdminDb();
  const codeHash = hashInviteCode(params.code);
  const matches = await db
    .collection(INVITE_CODES_COLLECTION)
    .where('codeHash', '==', codeHash)
    .limit(1)
    .get();

  if (matches.empty) {
    throw new Error('That access code is not valid');
  }

  const codeDoc = matches.docs[0]!;
  const codeRef = codeDoc.ref;
  const entitlementRef = db.collection(ENTITLEMENTS_COLLECTION).doc(params.uid);

  return db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(codeRef);
    if (!codeSnap.exists) throw new Error('That access code is not valid');
    const codeData = (codeSnap.data() || {}) as Record<string, unknown>;
    if (codeData.revokedAt) throw new Error('That access code has been revoked');

    const maxRedemptions = Number(codeData.maxRedemptions || 1);
    const redemptionCount = Number(codeData.redemptionCount || 0);
    const redemptions = Array.isArray(codeData.redemptions)
      ? [...(codeData.redemptions as InviteRedemption[])]
      : [];
    const already = redemptions.some((entry) => entry?.uid === params.uid);
    if (!already && redemptionCount >= maxRedemptions) {
      throw new Error('That access code has no redemptions left');
    }

    const durationDays = validateDurationDays(codeData.durationDays);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const existingEntitlement = await tx.get(entitlementRef);
    if (existingEntitlement.exists) {
      const existing = (existingEntitlement.data() || {}) as Record<string, unknown>;
      const existingExpiry = asIso(existing.expiresAt);
      if (
        existing.status === 'active' &&
        existingExpiry &&
        Date.parse(existingExpiry) > now.getTime() &&
        existing.codeId !== codeRef.id
      ) {
        const keepUntil = Math.max(Date.parse(existingExpiry), expiresAt.getTime());
        expiresAt.setTime(keepUntil);
      }
    }

    const redemption: InviteRedemption = {
      uid: params.uid,
      email: params.email,
      redeemedAt: now.toISOString(),
      entitlementExpiresAt: expiresAt.toISOString(),
    };

    if (!already) {
      redemptions.push(redemption);
      tx.update(codeRef, {
        redemptionCount: redemptionCount + 1,
        redemptions,
      });
    } else {
      const nextRedemptions = redemptions.map((entry) =>
        entry?.uid === params.uid
          ? {
              ...entry,
              email: params.email,
              redeemedAt: now.toISOString(),
              entitlementExpiresAt: expiresAt.toISOString(),
            }
          : entry,
      );
      tx.update(codeRef, { redemptions: nextRedemptions });
    }

    const entitlement = {
      uid: params.uid,
      email: params.email,
      status: 'active' as const,
      codeId: codeRef.id,
      codeMasked: String(codeData.codeMasked || ''),
      label: String(codeData.label || ''),
      durationDays,
      redeemedAt: Timestamp.fromDate(now),
      expiresAt: Timestamp.fromDate(expiresAt),
      updatedAt: Timestamp.fromDate(now),
    };
    tx.set(entitlementRef, entitlement, { merge: true });

    return serializeEntitlement(params.uid, {
      ...entitlement,
      redeemedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      updatedAt: now.toISOString(),
    });
  });
}

export async function getEntitlementForUser(uid: string) {
  const db = getAdminDb();
  const ref = db.collection(ENTITLEMENTS_COLLECTION).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return null;

  const data = (snap.data() || {}) as Record<string, unknown>;
  const entitlement = serializeEntitlement(uid, data, true);
  if (entitlement.status === 'expired' && data.status !== 'expired' && data.status !== 'revoked') {
    await ref.set(
      {
        status: 'expired',
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }
  return entitlement;
}
