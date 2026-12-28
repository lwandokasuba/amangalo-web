import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getMoney } from '@/server/moneyService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const range = new URL(req.url).searchParams.get('range') === 'month' ? 'month' : 'today';
  return ok(await getMoney(await requireCaller(req), params.id, range));
});
