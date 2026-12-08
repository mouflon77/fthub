import { readSessionEmail } from '@/lib/admin/auth';
import { validateDurationDays } from '@/lib/sidekick/code-format';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const email = await readSessionEmail();
    if (!email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { listInviteCodes } = await import('@/lib/sidekick/codes');
    const codes = await listInviteCodes();
    return Response.json({ codes });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Could not list invite codes' },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const email = await readSessionEmail();
    if (!email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as {
      durationDays?: unknown;
      count?: unknown;
      label?: unknown;
      maxRedemptions?: unknown;
    } | null;

    const durationDays = validateDurationDays(body?.durationDays);
    const count = Number(body?.count ?? 1);
    const maxRedemptions = Number(body?.maxRedemptions ?? 1);
    const label = typeof body?.label === 'string' ? body.label : '';

    if (!Number.isInteger(count) || count < 1 || count > 50) {
      return Response.json({ error: 'count must be an integer between 1 and 50' }, { status: 400 });
    }
    if (!Number.isInteger(maxRedemptions) || maxRedemptions < 1 || maxRedemptions > 1000) {
      return Response.json({ error: 'maxRedemptions must be an integer between 1 and 1000' }, { status: 400 });
    }

    const { createInviteCodes } = await import('@/lib/sidekick/codes');
    const codes = await createInviteCodes({
      count,
      durationDays,
      label,
      maxRedemptions,
      createdBy: email,
    });

    return Response.json({ codes });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not create invite codes';
    const status =
      message.includes('durationDays') || message.includes('must be')
        ? 400
        : message.includes('FIREBASE_SERVICE_ACCOUNT_JSON') || message.includes('not configured')
          ? 503
          : 500;
    return Response.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const email = await readSessionEmail();
    if (!email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await request.json().catch(() => null)) as {
      id?: string;
      action?: string;
    } | null;

    if (!body?.id?.trim()) {
      return Response.json({ error: 'Missing code id' }, { status: 400 });
    }
    if (body.action !== 'revoke') {
      return Response.json({ error: 'Unsupported action' }, { status: 400 });
    }

    const { revokeInviteCode } = await import('@/lib/sidekick/codes');
    const code = await revokeInviteCode(body.id.trim());
    return Response.json({ code });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not revoke invite code';
    const status =
      message.includes('not found')
        ? 404
        : message.includes('FIREBASE_SERVICE_ACCOUNT_JSON') || message.includes('not configured')
          ? 503
          : 500;
    return Response.json({ error: message }, { status });
  }
}
