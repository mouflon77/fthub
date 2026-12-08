import { createHash, randomBytes } from 'crypto';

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
