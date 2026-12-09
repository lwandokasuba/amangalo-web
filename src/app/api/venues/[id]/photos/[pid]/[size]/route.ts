import { handler, notFound } from '@/server/http';
import { getPhotoBytes } from '@/server/venueService';

/** Public image bytes. Photo ids are never reused, so responses are immutable. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string; pid: string; size: string } }) => {
  if (params.size !== 'lg' && params.size !== 'md' && params.size !== 'th') throw notFound();
  const { data, type } = await getPhotoBytes(params.id, params.pid, params.size);
  return new Response(new Uint8Array(data), {
    headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(data.byteLength) },
  });
});
