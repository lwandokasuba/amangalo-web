import { optionalCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { getBookingForCustomer } from '@/server/venueService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (req: Request, { params }: { params: { token: string } }) => (
  ok(await getBookingForCustomer(params.token, await optionalCaller(req).catch(() => null)))
));
