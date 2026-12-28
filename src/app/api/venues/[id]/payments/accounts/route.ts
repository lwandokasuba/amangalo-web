import { usePaymentAccountSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { listPaymentAccounts, usePaymentAccount } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => ok(await listPaymentAccounts(await requireCaller(req), params.id)));

/** Point this venue at one of the organisation's MoMo accounts. */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const { accountId } = await parseBody(req, usePaymentAccountSchema);
  await usePaymentAccount(await requireCaller(req), params.id, accountId);
  return ok();
});
