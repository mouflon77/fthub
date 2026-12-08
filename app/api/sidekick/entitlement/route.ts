import { verifyFirebaseIdToken } from '@/lib/firebase/admin';
import { getEntitlementForUser } from '@/lib/sidekick/codes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    const entitlement = await getEntitlementForUser(decoded.uid);
    return Response.json({
      entitlement,
      entitled: Boolean(entitlement && entitlement.status === 'active'),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load entitlement';
    const status = message.includes('Bearer') || message.includes('token') ? 401 : 500;
    return Response.json({ error: message }, { status });
  }
}
