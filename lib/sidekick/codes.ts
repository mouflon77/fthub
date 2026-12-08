import { getAdminDb } from '@/lib/firebase/admin';
import {
  generateInviteCodePlaintext,
  hashInviteCode,
  normalizeInviteCode,
  validateDurationDays,
  type EntitlementRecord,
  type EntitlementStatus,
  type InviteCodeStatus,
  type InviteRedemption,
  type SidekickInviteCode,
} from '@/lib/sidekick/code-format';

export * from '@/lib/sidekick/code-format';

export const INVITE_CODES_COLLECTION = 'sidekick_invite_codes';
export const ENTITLEMENTS_COLLECTION = 'sidekick_entitlements';

function asIso(value: unknown) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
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
  const { FieldValue } = await import('firebase-admin/firestore');
  const count = Math.min(Math.max(Math.trunc(params.count), 1), 50);
  const durationDays = validateDurationDays(params.durationDays);
  const maxRedemptions = Math.min(Math.max(Math.trunc(params.maxRedemptions || 1), 1), 1000);
  const label = String(params.label || '').trim().slice(0, 80);
  const db = await getAdminDb();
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
  const db = await getAdminDb();
  const snap = await db.collection(INVITE_CODES_COLLECTION).orderBy('createdAt', 'desc').limit(200).get();
  return snap.docs.map((doc) => serializeInviteCode(doc.id, doc.data() as Record<string, unknown>));
}

export async function revokeInviteCode(id: string) {
  const { FieldValue } = await import('firebase-admin/firestore');
  const db = await getAdminDb();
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
  const { Timestamp } = await import('firebase-admin/firestore');
  const db = await getAdminDb();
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
  const { FieldValue } = await import('firebase-admin/firestore');
  const db = await getAdminDb();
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
