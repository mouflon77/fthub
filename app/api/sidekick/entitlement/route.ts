export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { verifyFirebaseIdToken } = await import('@/lib/firebase/admin');
    const { getEntitlementForUser } = await import('@/lib/sidekick/codes');
    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    const entitlement = await getEntitlementForUser(decoded.uid);
    return Response.json({
      entitlement,
      entitled: Boolean(entitlement && entitlement.status === 'active'),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load entitlement';
    const status =
      message.includes('Bearer') || message.includes('token')
        ? 401
        : message.includes('FIREBASE_SERVICE_ACCOUNT_JSON') || message.includes('not configured')
          ? 503
          : 500;
    return Response.json({ error: message }, { status });
  }
}
