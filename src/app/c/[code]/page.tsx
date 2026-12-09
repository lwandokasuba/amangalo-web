import { notFound, redirect } from 'next/navigation';
import { resolveJoinCode } from '@/server/repo';

/** Short link: /c/ABC123 → the competition page (what people paste in WhatsApp). */
export default async function ShortLink({ params, searchParams }: { params: { code: string }; searchParams: { s?: string } }) {
  const ref = await resolveJoinCode(params.code);
  if (!ref) notFound();
  redirect(`/competitions/${ref.slug}${searchParams.s ? `?src=${encodeURIComponent(searchParams.s)}` : ''}`);
}
