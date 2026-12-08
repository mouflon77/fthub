import { readSessionEmail } from '@/lib/admin/auth';
import { revokeInviteCode } from '@/lib/sidekick/codes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const email = await readSessionEmail();
  if (!email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await context.params;
  if (!id?.trim()) {
    return Response.json({ error: 'Missing code id' }, { status: 400 });
  }

  try {
    const code = await revokeInviteCode(id.trim());
    return Response.json({ code });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not revoke invite code';
    const status = message.includes('not found') ? 404 : 500;
    return Response.json({ error: message }, { status });
  }
}
