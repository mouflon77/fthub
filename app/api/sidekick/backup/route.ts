export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function mapAdminError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Backup request failed';
  if (message.includes('Bearer') || message.includes('token')) return jsonError(message, 401);
  if (
    message.includes('SERVICE_ACCOUNT') ||
    message.includes('not configured') ||
    message.includes('Sidekick app DB Admin')
  ) {
    return jsonError(message, 503);
  }
  if (message.includes('1MB') || message.includes('required')) return jsonError(message, 400);
  return jsonError(message, 500);
}

/**
 * GET /api/sidekick/backup
 * Auth: OCB Website Firebase ID token (gen-lang-client-0260773661)
 * Data: Sidekick project (sidekick-app-data) / sidekick_backups/{uid}
 */
export async function GET(request: Request) {
  try {
    const { verifyFirebaseIdToken } = await import('@/lib/firebase/admin');
    const { getSidekickBackupDoc } = await import('@/lib/sidekick/backup');
    const {
      getSidekickAppDatabaseId,
      getSidekickAppProjectId,
    } = await import('@/lib/firebase/sidekick-app-admin');

    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    const doc = await getSidekickBackupDoc(decoded.uid);
    if (!doc) {
      return Response.json({
        ok: true,
        found: false,
        projectId: getSidekickAppProjectId(),
        databaseId: getSidekickAppDatabaseId(),
        backup: null,
      });
    }

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(doc.stateBackupJson) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    return Response.json({
      ok: true,
      found: true,
      projectId: getSidekickAppProjectId(),
      databaseId: getSidekickAppDatabaseId(),
      backup: parsed,
      meta: {
        userIdHash: doc.userIdHash,
        firebaseUid: doc.firebaseUid,
        interestTopics: doc.interestTopics,
        platformsConfigured: doc.platformsConfigured,
        updatedAt: doc.updatedAt,
      },
    });
  } catch (error) {
    return mapAdminError(error);
  }
}

/**
 * PUT /api/sidekick/backup
 * Body: { userIdHash?, stateBackupJson | backup, interestTopics?, platformsConfigured?, updatedAt? }
 */
export async function PUT(request: Request) {
  try {
    const { verifyFirebaseIdToken } = await import('@/lib/firebase/admin');
    const { upsertSidekickBackupDoc } = await import('@/lib/sidekick/backup');
    const {
      getSidekickAppDatabaseId,
      getSidekickAppProjectId,
    } = await import('@/lib/firebase/sidekick-app-admin');

    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    let stateBackupJson = '';
    if (typeof body.stateBackupJson === 'string' && body.stateBackupJson.trim()) {
      stateBackupJson = body.stateBackupJson;
    } else if (body.backup && typeof body.backup === 'object') {
      stateBackupJson = JSON.stringify(body.backup);
    } else {
      return jsonError('Provide stateBackupJson or backup object', 400);
    }

    const saved = await upsertSidekickBackupDoc({
      firebaseUid: decoded.uid,
      userIdHash: typeof body.userIdHash === 'string' ? body.userIdHash : '',
      stateBackupJson,
      interestTopics: Array.isArray(body.interestTopics) ? body.interestTopics.map(String) : [],
      platformsConfigured: Array.isArray(body.platformsConfigured)
        ? body.platformsConfigured.map(String)
        : [],
      updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : undefined,
    });

    return Response.json({
      ok: true,
      synced: true,
      projectId: getSidekickAppProjectId(),
      databaseId: getSidekickAppDatabaseId(),
      updatedAt: saved.updatedAt,
    });
  } catch (error) {
    return mapAdminError(error);
  }
}

/**
 * DELETE /api/sidekick/backup
 */
export async function DELETE(request: Request) {
  try {
    const { verifyFirebaseIdToken } = await import('@/lib/firebase/admin');
    const { deleteSidekickBackupDoc } = await import('@/lib/sidekick/backup');

    const decoded = await verifyFirebaseIdToken(request.headers.get('authorization'));
    await deleteSidekickBackupDoc(decoded.uid);
    return Response.json({ ok: true, deleted: true });
  } catch (error) {
    return mapAdminError(error);
  }
}
