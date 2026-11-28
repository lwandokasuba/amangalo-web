import { z } from 'zod';
import { requireCaller } from '@/server/auth';
import { badRequest, handler, notFound, ok, parseBody } from '@/server/http';
import { getVenue } from '@/server/venueRepo';
import { addPhoto, updatePhotos } from '@/server/venueService';

/** Public photo list (ids, colours, alt) for poster backdrops. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const v = await getVenue(params.id);
  if (!v) throw notFound('Venue not found.');
  return ok({ name: v.name, photos: (v.photos ?? []).map((p) => ({ id: p.id, color: p.color, alt: p.alt })) }, { headers: { 'Cache-Control': 'public, max-age=300' } });
});

/** Multipart upload of an already-resized photo (see lib/client/imageProcess). */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const caller = await requireCaller(req);
  const form = await req.formData().catch(() => null);
  if (!form) throw badRequest('Expected a form upload.');
  const lg = form.get('lg');
  const md = form.get('md');
  const th = form.get('th');
  if (!(lg instanceof Blob) || !(md instanceof Blob) || !(th instanceof Blob)) throw badRequest('Missing image.');
  const photo = await addPhoto(caller, params.id, {
    lg: new Uint8Array(await lg.arrayBuffer()),
    md: new Uint8Array(await md.arrayBuffer()),
    th: new Uint8Array(await th.arrayBuffer()),
    lqip: String(form.get('lqip') ?? ''),
    color: String(form.get('color') ?? ''),
    w: Number(form.get('w')) || 1600,
    h: Number(form.get('h')) || 1000,
    alt: String(form.get('alt') ?? ''),
  });
  return ok(photo, { status: 201 });
});

const patchSchema = z.object({ order: z.array(z.string().max(20)).max(6), alts: z.record(z.string().max(120)).default({}) });

export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const { order, alts } = await parseBody(req, patchSchema);
  await updatePhotos(await requireCaller(req), params.id, order, alts);
  return ok();
});
