import { handler, ok } from '@/server/http';
import { paymentStatus } from '@/server/venueService';

export const dynamic = 'force-dynamic';

/** Poll a payment; asks the provider if still pending. The id is an unguessable UUID. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string; pid: string } }) => ok(await paymentStatus(params.id, params.pid)));
