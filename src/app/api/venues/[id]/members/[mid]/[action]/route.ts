import { memberCashSchema, memberMomoSchema } from '@/lib/schemas';
import { requireCaller } from '@/server/auth';
import { handler, notFound, ok, originOf, parseBody } from '@/server/http';
import { memberClaimLink, recordMemberPayment, requestMemberMomo } from '@/server/memberService';

type Ctx = { params: { id: string; mid: string; action: string } };

/** cash: record a desk payment · momo: send a MoMo prompt · claim-link: a fresh link for a phone-only member. */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const caller = await requireCaller(req);
  switch (params.action) {
    case 'cash': return ok(await recordMemberPayment(caller, params.id, params.mid, await parseBody(req, memberCashSchema)));
    case 'momo': return ok(await requestMemberMomo(caller, params.id, params.mid, await parseBody(req, memberMomoSchema), originOf(req)));
    case 'claim-link': return ok(await memberClaimLink(caller, params.id, params.mid));
    default: throw notFound();
  }
});
