import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { Clock, MapPin } from 'lucide-react';
import { cn } from '@/lib/cn';
import { photoUrl } from '@/lib/venues/photos';
import type { Venue, VenuePhoto } from '@/lib/venues/types';

/**
 * A/B/D: blurred backdrop variants (desktop). C: dissolving cover, text below.
 * C1–C4: dissolving cover with the text ON the photo (see docs/design/venue-photos).
 */
export const HERO_VARIANTS = ['A', 'B', 'C', 'D', 'C1', 'C2', 'C3', 'C4'] as const;
export type HeroVariant = (typeof HERO_VARIANTS)[number] | 'auto';
type Overlay = 'C1' | 'C2' | 'C3' | 'C4';

/** Shipped default on phones (chosen after comparing; see docs). */
export const MOBILE_DEFAULT: Overlay = 'C2';

export interface HeroContent {
  crumbs: { href?: string; label: string }[];
  title: string;
  address: string;
  price: string;
  hours: string;
  /** e.g. "Not taking bookings" */
  badge?: ReactNode;
  whatsappHref?: string | null;
  /** Extra actions (e.g. staff "Open desk"). */
  actions?: ReactNode;
}

/**
 * Venue page header with the venue's photo blended into the page.
 * The blurred layer is the ~1 KB inline placeholder (no network request); masks
 * fade into var(--bg), so it works in light and dark. Text over photos uses white
 * on a dark scrim of at least 0.55 opacity, or theme text where the photo is
 * faint (limits verified in tests/unit/hero-contrast.test.ts).
 */
export function VenueHero({ venue, variant = 'auto', content, children }: {
  venue: Pick<Venue, 'id' | 'name' | 'photos'>;
  variant?: HeroVariant;
  content: HeroContent;
  /** Shown below the hero (description etc.). */
  children?: ReactNode;
}) {
  const photos = venue.photos ?? [];
  const cover = photos[0];
  if (!cover) {
    return (
      <header className="relative -mx-4 -mt-4 space-y-3 px-4 pb-2 pt-4 lg:-mx-8 lg:-mt-6 lg:px-8 lg:pt-6">
        <Crumbs items={content.crumbs} />
        <Details content={content} />
        {children}
      </header>
    );
  }
  const vars = { '--photo-color': cover.color } as CSSProperties;

  if (variant === 'auto') {
    return (
      <>
        <div className="lg:hidden">
          <OverlayCover venueId={venue.id} photos={photos} vars={vars} kind={MOBILE_DEFAULT} content={content}>{children}</OverlayCover>
        </div>
        <div className="hidden lg:block">
          <BackdropHeader venueId={venue.id} photos={photos} cover={cover} vars={vars} variant={photos.length > 1 ? 'D' : 'A'} content={content}>{children}</BackdropHeader>
        </div>
      </>
    );
  }
  if (variant === 'C') return <DissolvingCover venueId={venue.id} photos={photos} vars={vars} content={content}>{children}</DissolvingCover>;
  if (variant.startsWith('C')) {
    return <OverlayCover venueId={venue.id} photos={photos} vars={vars} kind={variant as Overlay} content={content}>{children}</OverlayCover>;
  }
  return <BackdropHeader venueId={venue.id} photos={photos} cover={cover} vars={vars} variant={variant} content={content}>{children}</BackdropHeader>;
}

/* ---------------- text blocks ---------------- */

function Crumbs({ items, onPhoto }: { items: HeroContent['crumbs']; onPhoto?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center gap-2 text-xs', onPhoto ? 'text-white' : 'text-fg-3')}>
      {items.map((c, i) => (
        <span key={c.label} className="flex items-center gap-2">
          {i ? <span aria-hidden>/</span> : null}
          {c.href ? <Link href={c.href} className={onPhoto ? 'hover:underline' : 'hover:text-fg'}>{c.label}</Link> : <span>{c.label}</span>}
        </span>
      ))}
    </nav>
  );
}

function WhatsApp({ href, onPhoto }: { href: string; onPhoto?: boolean }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={cn('inline-flex h-8 items-center rounded border px-3 text-sm font-medium',
        onPhoto ? 'border-white/80 bg-black/30 text-white hover:bg-black/45' : 'border-success/60 text-success hover:bg-success/10')}>
      WhatsApp
    </a>
  );
}

/** Theme-coloured title + details, for page backgrounds. */
function Details({ content }: { content: HeroContent }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-xl font-bold tracking-tight lg:text-2xl">{content.title}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-2">
          {content.badge}
          <span className="inline-flex items-center gap-1"><MapPin size={14} strokeWidth={1.5} aria-hidden />{content.address}</span>
          <span aria-hidden>·</span><span className="tnum">{content.price}</span>
        </p>
        <p className="mt-1 flex items-center gap-1 text-xs text-fg-3"><Clock size={12} strokeWidth={1.5} aria-hidden />{content.hours}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {content.whatsappHref ? <WhatsApp href={content.whatsappHref} /> : null}
        {content.actions}
      </div>
    </div>
  );
}

/** White text for use on a ≥0.55 dark scrim. */
function PhotoDetails({ content, align = 'left', size = 'lg' }: { content: HeroContent; align?: 'left' | 'center'; size?: 'lg' | 'xl' }) {
  const center = align === 'center';
  return (
    <div className={cn('space-y-2 text-white', center && 'text-center')}>
      <h1 className={cn('font-semibold leading-tight [text-wrap:balance]', size === 'xl' ? 'text-[28px]' : 'text-2xl')}>{content.title}</h1>
      <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-sm', center && 'justify-center')}>
        {content.badge}
        <span className="inline-flex items-center gap-1"><MapPin size={14} strokeWidth={1.5} aria-hidden />{content.address}</span>
        <span aria-hidden>·</span><span className="font-medium tnum">{content.price}</span>
      </p>
      <p className={cn('flex items-center gap-1 text-xs', center && 'justify-center')}><Clock size={12} strokeWidth={1.5} aria-hidden />{content.hours}</p>
      {content.whatsappHref || content.actions ? (
        <div className={cn('flex flex-wrap gap-2 pt-1', center && 'justify-center')}>
          {content.whatsappHref ? <WhatsApp href={content.whatsappHref} onPhoto /> : null}
          {content.actions}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- photo layers ---------------- */

function CoverSlides({ venueId, photos, sharpClass }: { venueId: string; photos: VenuePhoto[]; sharpClass?: string }) {
  const multi = photos.length > 1;
  return (
    <ul aria-label={multi ? 'Photos' : undefined} className={cn('scrollbar-none flex h-full', multi && 'snap-x snap-mandatory overflow-x-auto')}>
      {photos.map((p, i) => (
        <li key={p.id} className="relative h-full w-full shrink-0 snap-start overflow-hidden" style={{ backgroundColor: p.color }}>
          <Placeholder photo={p} blur="blur-[2px] scale-105" />
          <SharpImg venueId={venueId} photo={p} sizes="100vw" className={cn('absolute inset-0 h-full w-full object-cover', sharpClass)} eager={i === 0} />
        </li>
      ))}
    </ul>
  );
}

function Counter({ n }: { n: number }) {
  if (n < 2) return null;
  return <span className="pointer-events-none absolute right-3 top-3 z-10 rounded-full bg-black/55 px-2 py-0.5 text-2xs text-white tnum">1/{n} · swipe</span>;
}

/** C: photo dissolves into the page, theme text below. */
function DissolvingCover({ venueId, photos, vars, content, children }: { venueId: string; photos: VenuePhoto[]; vars: CSSProperties; content: HeroContent; children?: ReactNode }) {
  return (
    <header className="relative isolate -mx-4 -mt-4 lg:-mx-8 lg:-mt-6" style={vars}>
      <div className="venue-ambient relative h-[240px] lg:h-[320px]" style={{ maskImage: MASK.C, WebkitMaskImage: MASK.C }}>
        <CoverSlides venueId={venueId} photos={photos} />
      </div>
      <Counter n={photos.length} />
      <div className="relative -mt-10 space-y-3 px-4 lg:-mt-16 lg:px-8">
        <div className="[&_*]:!text-fg"><Crumbs items={content.crumbs} /></div>
        <Details content={content} />
        {children}
      </div>
    </header>
  );
}

/**
 * C1–C4: text on the photo.
 * - C1 centred: even scrim, text centred in the photo
 * - C2 lower-left: scrim rises from the bottom, editorial left-aligned text
 * - C3 glass: frosted dark card centred over a lightly dimmed photo
 * - C4 melt: sharp top, the photo melts into its own blur behind the text
 * The scrim and text live outside the dissolve mask, so text never sits on a faded area.
 */
function OverlayCover({ venueId, photos, vars, kind, content, children }: {
  venueId: string; photos: VenuePhoto[]; vars: CSSProperties; kind: Overlay; content: HeroContent; children?: ReactNode;
}) {
  const height = kind === 'C2' ? 'h-[340px]' : 'h-[360px]';
  const cover = photos[0];
  return (
    <header className="relative isolate -mx-4 -mt-4 lg:-mx-8 lg:-mt-6" style={vars}>
      <div className={cn('relative', height)}>
        <div className="venue-ambient absolute inset-0" style={{ maskImage: MASK.overlay, WebkitMaskImage: MASK.overlay }}>
          <CoverSlides venueId={venueId} photos={photos} />
          {kind === 'C4' ? (
            <div aria-hidden className="pointer-events-none absolute inset-0" style={{ maskImage: MASK.melt, WebkitMaskImage: MASK.melt }}>
              <Placeholder photo={cover} blur="blur-[24px] saturate-[1.3] scale-125" />
            </div>
          ) : null}
        </div>
        {/* Scrim: guarantees ≥0.55 black wherever text sits (also in Lite mode, where the photo is hidden). */}
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: SCRIM[kind], maskImage: MASK.scrim, WebkitMaskImage: MASK.scrim }} />
        <Counter n={photos.length} />
        <div className="pointer-events-none absolute inset-x-0 top-0 px-4 pt-4 lg:px-8 [&_a]:pointer-events-auto">
          <Crumbs items={content.crumbs} onPhoto />
        </div>
        <div className={cn('pointer-events-none absolute inset-x-0 px-5 [&_a]:pointer-events-auto [&_button]:pointer-events-auto',
          kind === 'C2' || kind === 'C4' ? 'bottom-[18%]' : 'top-[22%] bottom-[18%] flex items-center justify-center')}>
          {kind === 'C3' ? (
            <div className="w-full rounded-lg border border-white/15 bg-black/55 p-4 backdrop-blur-md">
              <PhotoDetails content={content} align="center" />
            </div>
          ) : (
            <PhotoDetails content={content} align={kind === 'C2' ? 'left' : 'center'} size={kind === 'C1' ? 'xl' : 'lg'} />
          )}
        </div>
      </div>
      {children ? <div className="relative space-y-3 px-4 pt-1 lg:px-8">{children}</div> : null}
    </header>
  );
}

function BackdropHeader({ venueId, photos, cover, vars, variant, content, children }: {
  venueId: string; photos: VenuePhoto[]; cover: VenuePhoto; vars: CSSProperties; variant: HeroVariant; content: HeroContent; children?: ReactNode;
}) {
  const height = variant === 'B' ? 'h-[220px]' : 'h-[300px] lg:h-[340px]';
  return (
    <header className="relative isolate space-y-3" style={vars}>
      <div
        aria-hidden
        className={cn('venue-ambient pointer-events-none absolute -inset-x-4 -top-4 -z-10 overflow-hidden lg:-inset-x-8 lg:-top-6', height)}
        style={{
          // Fade downwards into the page and feather the sides, so no edges show on wide screens.
          maskImage: `${variant === 'B' ? MASK.B : MASK.A}, ${MASK.sides}`,
          WebkitMaskImage: `${variant === 'B' ? MASK.B : MASK.A}, ${MASK.sides}`,
          maskComposite: 'intersect',
          WebkitMaskComposite: 'source-in',
        }}
      >
        <Placeholder photo={cover} blur={cn('blur-[32px] saturate-[1.6] scale-125', variant === 'B' ? 'opacity-40' : 'opacity-[0.35]')} />
      </div>
      {/* Breadcrumb sits on the strongest part of the wash, so it uses full-contrast text. */}
      <div className="[&_*]:!text-fg"><Crumbs items={content.crumbs} /></div>
      {variant === 'A' ? <PhotoCard venueId={venueId} photo={cover} /> : null}
      {variant === 'D' ? <PhotoStrip venueId={venueId} photos={photos} /> : null}
      <Details content={content} />
      {children}
    </header>
  );
}

/** Black scrim per overlay variant; text bands are ≥0.55 (see hero-contrast test). */
const SCRIM: Record<Overlay, string> = {
  // Breadcrumb band 0–10% and text bands are ≥0.55; photo breathes in between.
  C1: 'linear-gradient(to bottom, rgba(0,0,0,.62) 0, rgba(0,0,0,.58) 10%, rgba(0,0,0,.42) 15%, rgba(0,0,0,.58) 22%, rgba(0,0,0,.62) 82%, rgba(0,0,0,.35) 100%)',
  C2: 'linear-gradient(to bottom, rgba(0,0,0,.62) 0, rgba(0,0,0,.58) 10%, rgba(0,0,0,.12) 18%, rgba(0,0,0,.12) 24%, rgba(0,0,0,.58) 36%, rgba(0,0,0,.72) 82%, rgba(0,0,0,.4) 100%)',
  C3: 'linear-gradient(to bottom, rgba(0,0,0,.62) 0, rgba(0,0,0,.58) 10%, rgba(0,0,0,.25) 16%, rgba(0,0,0,.25) 100%)',
  C4: 'linear-gradient(to bottom, rgba(0,0,0,.62) 0, rgba(0,0,0,.58) 10%, rgba(0,0,0,.12) 16%, rgba(0,0,0,.12) 22%, rgba(0,0,0,.58) 34%, rgba(0,0,0,.62) 82%, rgba(0,0,0,.35) 100%)',
};

const MASK = {
  /** Overlay covers: photo stays solid behind the text, then dissolves into the page. */
  overlay: 'linear-gradient(to bottom, #000 0, #000 84%, transparent 100%)',
  scrim: 'linear-gradient(to bottom, #000 0, #000 84%, transparent 100%)',
  melt: 'linear-gradient(to bottom, transparent 0, transparent 18%, #000 40%, #000 100%)',
  A: 'linear-gradient(to bottom, #000 0, #000 45%, transparent 100%)',
  B: 'linear-gradient(to bottom, #000 0, rgba(0,0,0,.45) 35%, transparent 100%)',
  C: 'linear-gradient(to bottom, #000 0, #000 55%, transparent 100%)',
  sides: 'linear-gradient(to right, transparent 0, #000 12%, #000 88%, transparent 100%)',
};

function Placeholder({ photo, blur }: { photo: VenuePhoto; blur: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo.lqip} alt="" aria-hidden className={cn('absolute inset-0 h-full w-full object-cover', blur)} style={{ backgroundColor: photo.color }} />
  );
}

function SharpImg({ venueId, photo, sizes, className, eager }: { venueId: string; photo: VenuePhoto; sizes: string; className?: string; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl(venueId, photo, 'md')}
      srcSet={`${photoUrl(venueId, photo, 'md')} 800w, ${photoUrl(venueId, photo, 'lg')} 1600w`}
      sizes={sizes}
      width={photo.w}
      height={photo.h}
      alt={photo.alt || ''}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      // @ts-expect-error fetchpriority is valid HTML; React 18 types lag behind
      fetchpriority={eager ? 'high' : 'low'}
      className={cn('venue-photo-img', className)}
    />
  );
}

function PhotoCard({ venueId, photo }: { venueId: string; photo: VenuePhoto }) {
  return (
    <figure
      className="relative aspect-[16/9] overflow-hidden rounded-lg border border-border lg:aspect-[21/8]"
      style={{ background: `url(${photo.lqip}) center/cover, ${photo.color}` }}
    >
      <SharpImg venueId={venueId} photo={photo} sizes="(min-width: 1024px) 900px, 100vw" className="h-full w-full object-cover" />
      {photo.alt ? <figcaption className="sr-only">{photo.alt}</figcaption> : null}
    </figure>
  );
}

function PhotoStrip({ venueId, photos }: { venueId: string; photos: VenuePhoto[] }) {
  return (
    <ul aria-label="Photos" className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      {photos.map((p, i) => (
        <li
          key={p.id}
          className="relative aspect-[16/10] w-[78%] shrink-0 snap-start overflow-hidden rounded-lg border border-border sm:w-[46%] lg:w-[32%]"
          style={{ background: `url(${p.lqip}) center/cover, ${p.color}` }}
        >
          <SharpImg venueId={venueId} photo={p} sizes="(min-width: 1024px) 300px, 80vw" className="h-full w-full object-cover" />
          <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-2xs text-white tnum">{i + 1}/{photos.length}</span>
        </li>
      ))}
    </ul>
  );
}

/** 48px list thumbnail: colour tile while loading, sport fallback when none. */
export function VenueThumb({ venueId, photo, fallback, size = 48 }: { venueId: string; photo?: Pick<VenuePhoto, 'id' | 'color'> | null; fallback: ReactNode; size?: number }) {
  if (!photo) {
    return <span className="inline-flex shrink-0 items-center justify-center rounded bg-surface text-fg-3" style={{ width: size, height: size }}>{fallback}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl(venueId, photo, 'th')}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className="venue-photo-img shrink-0 rounded object-cover"
      style={{ width: size, height: size, backgroundColor: photo.color }}
    />
  );
}
