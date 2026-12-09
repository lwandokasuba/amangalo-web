import { profileSchema, syncSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { deleteAccount, getProfile, syncUser, updateProfile } from '@/server/service';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request) => ok(await getProfile(await requireCaller(req))));

/** Called after every sign-in: upserts the user and merges a previous anonymous session. */
export const POST = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  const { anonToken } = await parseBody(req, syncSchema);
  return ok(await syncUser(caller, anonToken));
});

export const PATCH = handler(async (req: Request) => {
  const caller = await requireCaller(req);
  await updateProfile(caller, await parseBody(req, profileSchema));
  return ok();
});

export const DELETE = handler(async (req: Request) => {
  await deleteAccount(await requireCaller(req));
  return ok();
});
