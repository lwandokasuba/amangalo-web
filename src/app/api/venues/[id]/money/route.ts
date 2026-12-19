import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getMoney, type MoneyRange } from '@/server/moneyService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const r = new URL(req.url).searchParams.get('range');
  const range: MoneyRange = r === 'week' || r === 'month' ? r : 'today';
  return ok(await getMoney(await requireCaller(req), params.id, range));
});
