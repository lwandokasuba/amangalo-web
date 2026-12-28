import { requireCaller } from '@/server/auth';
import { handler, ok } from '@/server/http';
import { claimMember, getMemberClaim } from '@/server/memberService';

export const dynamic = 'force-dynamic';

export const GET = handler(async (_req: Request, { params }: { params: { token: string } }) => ok(await getMemberClaim(params.token)));

export const POST = handler(async (req: Request, { params }: { params: { token: string } }) => ok(await claimMember(await requireCaller(req), params.token)));
