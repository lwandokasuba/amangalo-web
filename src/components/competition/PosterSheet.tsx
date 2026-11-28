'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, MessageCircle, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice, Skeleton } from '@/components/ui/notice';
import { Sheet } from '@/components/ui/sheet';
import { track } from '@/lib/client/api';
import { composePoster, downloadBlob, fileSlug, shareImage, type Backdrop } from '@/lib/client/poster';
import { cn } from '@/lib/cn';
import { PHOTO_STYLES, POSTER_STYLES, STYLE_LABEL, type PosterQuery, type PosterStyle } from '@/lib/poster/model';

export interface PosterTarget {
  /** Sheet title, e.g. "Full-time poster". */
  title: string;
  /** Poster URL for a style/size; the sheet adds the cache version. */
  url: (q: PosterQuery) => string;
  version: string;
  alt: string;
  /** Message sent with the image, ending with the link. */
  shareText: string;
  fileName: string;
  /** Venue whose photos can be the backdrop. */
  venueId: string | null;
  analytics: string;
}

type Size = 'story' | 'feed';
type BackdropChoice = { kind: 'none' } | { kind: 'venue'; id: string } | { kind: 'own'; src: string };
const STYLE_KEY = 'ama.posterStyle';

/** Tiny CSS impressions of each style for the picker (no extra renders). */
const MOCK: Record<PosterStyle, string> = {
  split: 'bg-[linear-gradient(160deg,#2563EB_0_47%,#0b0b0c_47%_50%,#C8102E_50%)]',
  floodlight: 'bg-[radial-gradient(circle_at_20%_15%,rgba(37,99,235,.55),transparent_55%),radial-gradient(circle_at_80%_90%,rgba(200,16,46,.5),transparent_55%)] bg-[#0b0b0c]',
  terrace: 'bg-[linear-gradient(180deg,#10B981_0_24%,#f2efe6_24%_76%,#FACC15_76%)]',
};

export function PosterSheet({ target, open, onOpenChange }: { target: PosterTarget; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [style, setStyle] = useState<PosterStyle>('split');
  const [size, setSize] = useState<Size>('story');
  const [backdrop, setBackdrop] = useState<BackdropChoice>({ kind: 'none' });
  const [focusY, setFocusY] = useState(0.5);
  const [venuePhotos, setVenuePhotos] = useState<{ id: string; color: string; alt: string }[]>([]);
  // Read Lite mode up front (the sheet is client-only) so nothing loads before the first paint.
  const [lite] = useState(() => typeof document !== 'undefined' && document.documentElement.dataset.lite === '1');
  const [reveal, setReveal] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STYLE_KEY) as PosterStyle | null;
      if (saved && POSTER_STYLES.includes(saved)) setStyle(saved);
    } catch { /* private mode */ }
  }, []);

  useEffect(() => {
    if (!open || !target.venueId) return;
    fetch(`/api/venues/${target.venueId}/photos`).then((r) => (r.ok ? r.json() : null))
      .then((r: { photos: { id: string; color: string; alt: string }[] } | null) => setVenuePhotos(r?.photos ?? [])).catch(() => undefined);
  }, [open, target.venueId]);

  const usesPhoto = backdrop.kind !== 'none' && PHOTO_STYLES.includes(style);
  const posterUrl = target.url({ style, size, photo: usesPhoto, v: target.version });
  const backdropSrc = backdrop.kind === 'venue' ? `/api/venues/${target.venueId}/photos/${backdrop.id}/lg` : backdrop.kind === 'own' ? backdrop.src : null;
  const bd: Backdrop | null = usesPhoto && backdropSrc ? { src: backdropSrc, focusY } : null;
  const show = open && (!lite || reveal);
  const fileName = `${fileSlug(target.fileName)}-${style}.jpg`;

  // Build the final JPEG as soon as the options settle, so Share can run inside the tap.
  useEffect(() => {
    if (!show) return;
    let live = true;
    setState('loading');
    setMsg(null);
    composePoster(posterUrl, bd).then((blob) => {
      if (!live) return;
      setFile(new File([blob], fileName, { type: 'image/jpeg' }));
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(blob); });
      setState('ready');
    }).catch(() => live && setState('error'));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, posterUrl, bd?.src, bd?.focusY, fileName]);

  const pickStyle = (s: PosterStyle) => {
    setStyle(s);
    try { localStorage.setItem(STYLE_KEY, s); } catch { /* ignore */ }
  };

  const share = async () => {
    if (!file) return;
    const res = await shareImage(file, target.shareText);
    track('poster_share', { kind: target.analytics, style, size, backdrop: backdrop.kind, channel: res === 'unsupported' ? 'download' : 'native' });
    if (res === 'unsupported') {
      downloadBlob(file, file.name);
      setMsg('Saved to your downloads. Post it from your gallery to WhatsApp Status, Instagram or Facebook.');
    }
  };

  const ownPhoto = (f: File | undefined) => {
    if (!f) return;
    if (backdrop.kind === 'own') URL.revokeObjectURL(backdrop.src);
    setBackdrop({ kind: 'own', src: URL.createObjectURL(f) });
    setFocusY(0.5);
    if (!PHOTO_STYLES.includes(style)) pickStyle('split');
  };

  const ratio = size === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]';
  const thumbs = useMemo(() => venuePhotos.slice(0, 6), [venuePhotos]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={target.title} description="Share it on WhatsApp Status, Instagram or Facebook">
      <div className="space-y-4">
        <div className={cn('relative mx-auto w-full max-w-[260px] overflow-hidden rounded-lg border border-border bg-surface', ratio)}>
          {!show ? (
            <button type="button" onClick={() => setReveal(true)} className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-sm text-fg-2">
              <span className="font-medium text-fg">Show preview</span><span className="text-xs text-fg-3">about 120 KB</span>
            </button>
          ) : state === 'ready' && preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={target.alt} className="absolute inset-0 h-full w-full object-cover" data-poster-preview={posterUrl} />
          ) : state === 'error' ? (
            <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-fg-3">Couldn’t make the poster. Check your connection.</p>
          ) : <Skeleton className="absolute inset-0 rounded-none" />}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Style</legend>
          <div role="radiogroup" aria-label="Poster style" className="grid grid-cols-3 gap-2">
            {POSTER_STYLES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={style === s} onClick={() => pickStyle(s)}
                className={cn('flex flex-col items-center gap-1.5 rounded-md border p-2 text-xs', style === s ? 'border-accent bg-accent-soft font-medium text-fg' : 'border-border-strong text-fg-2')}>
                <span aria-hidden className={cn('h-14 w-8 rounded-sm border border-black/20', MOCK[s])} />
                {STYLE_LABEL[s]}
              </button>
            ))}
          </div>
        </fieldset>

        <div role="radiogroup" aria-label="Size" className="grid grid-cols-2 gap-1 rounded border border-border-strong p-0.5">
          {(['story', 'feed'] as const).map((z) => (
            <button key={z} type="button" role="radio" aria-checked={size === z} onClick={() => setSize(z)}
              className={cn('h-10 rounded-sm text-sm lg:h-8', size === z ? 'bg-hover font-medium text-fg' : 'text-fg-2')}>
              {z === 'story' ? 'Status 9:16' : 'Post 4:5'}
            </button>
          ))}
        </div>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Background</legend>
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Background">
            <button type="button" role="radio" aria-checked={backdrop.kind === 'none'} onClick={() => setBackdrop({ kind: 'none' })}
              className={cn('flex h-16 w-16 shrink-0 items-center justify-center rounded-md border text-xs', backdrop.kind === 'none' ? 'border-accent ring-2 ring-accent/40' : 'border-border-strong text-fg-2')}>
              Team colours
            </button>
            {thumbs.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={backdrop.kind === 'venue' && backdrop.id === p.id} aria-label={`Venue photo${p.alt ? `: ${p.alt}` : ''}`}
                onClick={() => { setBackdrop({ kind: 'venue', id: p.id }); setFocusY(0.5); if (!PHOTO_STYLES.includes(style)) pickStyle('split'); }}
                className={cn('h-16 w-16 shrink-0 overflow-hidden rounded-md border', backdrop.kind === 'venue' && backdrop.id === p.id ? 'border-accent ring-2 ring-accent/40' : 'border-border-strong')}
                style={{ background: p.color }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/venues/${target.venueId}/photos/${p.id}/th`} alt="" className="h-full w-full object-cover" loading="lazy" />
              </button>
            ))}
            <button type="button" role="radio" aria-checked={backdrop.kind === 'own'} onClick={() => fileInput.current?.click()}
              className={cn('flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-md border text-xs', backdrop.kind === 'own' ? 'border-accent ring-2 ring-accent/40' : 'border-dashed border-border-strong text-fg-2')}>
              {backdrop.kind === 'own'
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={backdrop.src} alt="Your photo" className="h-full w-full object-cover" />
                : <><ImagePlus size={18} strokeWidth={1.5} aria-hidden /> Your photo</>}
            </button>
            <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="Choose your own photo" data-testid="poster-photo"
              onChange={(e) => { ownPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          {backdrop.kind !== 'none' && !PHOTO_STYLES.includes(style) ? <p className="mt-1.5 text-xs text-fg-3">Terrace is printed on paper, so it has no photo. Pick Split or Floodlight to use the photo.</p> : null}
          {usesPhoto ? (
            <label className="mt-2 flex items-center gap-3 text-xs text-fg-3">
              Photo position
              <input type="range" min={0} max={100} value={Math.round(focusY * 100)} onChange={(e) => setFocusY(Number(e.target.value) / 100)} className="flex-1 accent-[var(--accent)]" aria-label="Photo position, top to bottom" />
            </label>
          ) : null}
          {backdrop.kind === 'own' ? <p className="mt-1 text-xs text-fg-3">Your photo stays on this phone. It isn’t uploaded.</p> : null}
        </fieldset>

        {msg ? <Notice tone="success">{msg}</Notice> : null}

        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" className="col-span-2" onClick={() => (show ? share() : setReveal(true))} disabled={show && state !== 'ready'} loading={show && state === 'loading'}>
            <Share2 size={16} strokeWidth={1.5} aria-hidden /> Share image
          </Button>
          <Button variant="secondary" disabled={!file} onClick={() => { if (file) { downloadBlob(file, file.name); track('poster_share', { kind: target.analytics, style, size, channel: 'download' }); } }}>
            <Download size={16} strokeWidth={1.5} aria-hidden /> Download
          </Button>
          <a href={`https://wa.me/?text=${encodeURIComponent(target.shareText)}`} target="_blank" rel="noopener noreferrer"
            onClick={() => track('poster_share', { kind: target.analytics, channel: 'wa_link' })}
            className="inline-flex h-12 items-center justify-center gap-2 rounded border border-success/60 text-sm text-success lg:h-10">
            <MessageCircle size={16} strokeWidth={1.5} aria-hidden /> Send link
          </a>
        </div>
      </div>
    </Sheet>
  );
}
