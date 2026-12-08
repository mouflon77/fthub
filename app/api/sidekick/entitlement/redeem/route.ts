import { verifyFirebaseIdToken } from '@/lib/firebase/admin';
import { redeemInviteCode } from '@/lib/sidekick/codes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    const body = (await request.json().catch(() => null)) as { code?: string } | null;
    const code = String(body?.code || '').trim();
    if (!code) {
      return Response.json({ error: 'Enter an access code' }, { status: 400 });
    }

    const entitlement = await redeemInviteCode({
      code,
      uid: decoded.uid,
      email: String(decoded.email || '').trim().toLowerCase(),
    });

    return Response.json({ entitlement });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not redeem access code';
    const status =
      message.includes('Bearer') || message.includes('token')
        ? 401
        : message.includes('not valid') || message.includes('revoked') || message.includes('redemptions')
          ? 400
          : 500;
    return Response.json({ error: message }, { status });
  }
}
