'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { ImagePlus, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Notice, EmptyState } from '@/components/ui/notice';
import { idToken } from '@/lib/client/session';
import { processPhoto } from '@/lib/client/imageProcess';
import { api, ApiError } from '@/lib/client/api';
import { photoUrl } from '@/lib/venues/photos';
import { VENUE_LIMITS, type Venue, type VenuePhoto } from '@/lib/venues/types';

/** Owners add up to 6 photos; they're resized on the phone before upload. */
export function PhotosTab({ venue }: { venue: Venue }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<VenuePhoto[]>(venue.photos ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const left = VENUE_LIMITS.photos - photos.length;

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setMsg(null);
    const list = [...files].slice(0, left);
    for (let i = 0; i < list.length; i += 1) {
      setBusy(`Preparing photo ${i + 1} of ${list.length}…`);
      try {
        const p = await processPhoto(list[i], VENUE_LIMITS.photoBytes);
        setBusy(`Uploading photo ${i + 1} of ${list.length} (${Math.round((p.lg.size + p.md.size + p.th.size) / 1024)} KB)…`);
        const form = new FormData();
        form.set('lg', p.lg);
        form.set('md', p.md);
        form.set('th', p.th);
        form.set('lqip', p.lqip);
        form.set('color', p.color);
        form.set('w', String(p.w));
        form.set('h', String(p.h));
        form.set('alt', '');
        const token = await idToken();
        const res = await fetch(`/api/venues/${venue.id}/photos`, { method: 'POST', body: form, headers: token ? { Authorization: `Bearer ${token}` } : {} });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? 'Upload failed.');
        setPhotos((cur) => [...cur, body as VenuePhoto]);
      } catch (err) {
        setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
        break;
      }
    }
    setBusy(null);
    if (input.current) input.current.value = '';
    router.refresh();
  };

  const save = async (next: VenuePhoto[], text = 'Saved.') => {
    setPhotos(next);
    try {
      await api(`/api/venues/${venue.id}/photos`, { method: 'PATCH', body: { order: next.map((p) => p.id), alts: Object.fromEntries(next.map((p) => [p.id, p.alt])) } });
      setMsg({ tone: 'success', text });
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not save.' });
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Delete this photo?')) return;
    try {
      await api(`/api/venues/${venue.id}/photos/${id}`, { method: 'DELETE' });
      setPhotos((cur) => cur.filter((p) => p.id !== id));
      router.refresh();
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof ApiError ? err.message : 'Could not delete.' });
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">Show the courts, the floodlights at night and the facilities. The first photo is the cover. Photos are shrunk on your phone before upload, so it costs little data.</p>
      {photos.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-md border border-border">
              <div className="relative aspect-[4/3]" style={{ background: `url(${p.lqip}) center/cover, ${p.color}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(venue.id, p, 'md')} alt={p.alt || `Photo ${i + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                {i === 0 ? <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-2xs font-medium text-white">Cover</span> : null}
              </div>
              <div className="space-y-2 p-2">
                <Input aria-label="Describe this photo" value={p.alt} maxLength={120} placeholder="e.g. Futsal 1 under lights"
                  onChange={(e) => setPhotos((cur) => cur.map((x) => (x.id === p.id ? { ...x, alt: e.target.value } : x)))}
                  onBlur={() => save(photos, 'Description saved.')} className="h-10 text-sm lg:h-9" />
                <div className="flex gap-1">
                  {i > 0 ? <Button size="sm" variant="ghost" onClick={() => save([p, ...photos.filter((x) => x.id !== p.id)], 'Cover updated.')}><Star size={14} aria-hidden /> Make cover</Button> : null}
                  <Button size="sm" variant="ghost" aria-label="Delete photo" className="ml-auto" onClick={() => remove(p.id)}><Trash2 size={14} /></Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No photos yet">Players pick a venue by its courts. A photo of a court under lights does most of the work.</EmptyState>}
      {left > 0 ? (
        <>
          <input ref={input} type="file" accept="image/*" multiple className="sr-only" id="photo-input" onChange={(e) => upload(e.target.files)} />
          <Button variant="secondary" loading={Boolean(busy)} onClick={() => input.current?.click()}>
            <ImagePlus size={16} strokeWidth={1.5} aria-hidden /> {photos.length ? 'Add photos' : 'Add your first photo'}
          </Button>
          <p className="text-xs text-fg-3">{left} of {VENUE_LIMITS.photos} left.</p>
        </>
      ) : <p className="text-xs text-fg-3">That’s the maximum of {VENUE_LIMITS.photos}. Delete one to add another.</p>}
      {busy ? <Notice>{busy}</Notice> : null}
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}
