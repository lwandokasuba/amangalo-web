import { requireCaller } from '@/server/auth';
import { badRequest, handler, ok } from '@/server/http';
import { getDesk } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const date = new URL(req.url).searchParams.get('date') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw badRequest('date must be YYYY-MM-DD');
  return ok(await getDesk(await requireCaller(req), params.id, date));
});
