import { autoScheduleSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, ok, parseBody } from '@/server/http';
import { autoSchedule } from '@/server/venueService';

export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => (
  ok(await autoSchedule(await requireCaller(req), params.id, await parseBody(req, autoScheduleSchema)))
));
