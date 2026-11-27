import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { photoUrl } from '@/lib/venues/photos';
import type { Venue, VenuePhoto } from '@/lib/venues/types';

export type HeroVariant = 'A' | 'B' | 'C' | 'D' | 'auto';

/**
 * Venue page header with the venue's photo blended into the page.
 *
 * `auto` (the default, chosen after comparing four designs; see docs/design/venue-photos):
 * - phones: the cover photo fills the top and dissolves into the page (C); with
 *   several photos it swipes, with a 1/4 counter
 * - desktop: a blurred backdrop from the ~1 KB inline placeholder plus a sharp
 *   photo card (A), or a gallery strip when there are several photos (D)
 * The blurred layer never costs a network request; a mask fades into var(--bg),
 * so it works unchanged in light and dark. Text sits where the photo's effective
 * opacity keeps WCAG AA (tests/unit/hero-contrast.test.ts).
 */
export function VenueHero({ venue, variant = 'auto', breadcrumb, children }: {
  venue: Pick<Venue, 'id' | 'name' | 'photos'>;
  variant?: HeroVariant;
  breadcrumb: ReactNode;
  children: ReactNode;
}) {
  const photos = venue.photos ?? [];
  const cover = photos[0];
  if (!cover) {
    return (
      <header className="hero-wash relative -mx-4 -mt-4 space-y-3 px-4 pb-2 pt-4 lg:-mx-8 lg:-mt-6 lg:px-8 lg:pt-6">
        {breadcrumb}
        {children}
      </header>
    );
  }
  const vars = { '--photo-color': cover.color } as CSSProperties;

  if (variant === 'auto') {
    return (
      <>
        <div className="lg:hidden">
          <DissolvingCover venueId={venue.id} photos={photos} breadcrumb={breadcrumb} vars={vars}>{children}</DissolvingCover>
        </div>
        <div className="hidden lg:block">
          <BackdropHeader venueId={venue.id} photos={photos} cover={cover} vars={vars} variant={photos.length > 1 ? 'D' : 'A'} breadcrumb={breadcrumb}>{children}</BackdropHeader>
        </div>
      </>
    );
  }

  if (variant === 'C') {
    return <DissolvingCover venueId={venue.id} photos={[cover]} breadcrumb={breadcrumb} vars={vars}>{children}</DissolvingCover>;
  }
  return <BackdropHeader venueId={venue.id} photos={photos} cover={cover} vars={vars} variant={variant} breadcrumb={breadcrumb}>{children}</BackdropHeader>;
}

function DissolvingCover({ venueId, photos, breadcrumb, vars, children }: { venueId: string; photos: VenuePhoto[]; breadcrumb: ReactNode; vars: CSSProperties; children: ReactNode }) {
  const multi = photos.length > 1;
  return (
    <header className="relative isolate -mx-4 -mt-4 lg:-mx-8 lg:-mt-6" style={vars}>
      <div className="venue-ambient relative h-[240px] lg:h-[320px]" style={{ maskImage: MASK.C, WebkitMaskImage: MASK.C }}>
        <ul aria-label={multi ? 'Photos' : undefined} className={cn('scrollbar-none flex h-full', multi && 'snap-x snap-mandatory overflow-x-auto')}>
          {photos.map((p, i) => (
            <li key={p.id} className="relative h-full w-full shrink-0 snap-start overflow-hidden" style={{ backgroundColor: p.color }}>
              <Placeholder photo={p} blur="blur-[2px] scale-105" />
              <SharpImg venueId={venueId} photo={p} sizes="100vw" className="absolute inset-0 h-full w-full object-cover" eager={i === 0} />
              {multi ? <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2 py-0.5 text-2xs text-white tnum">{i + 1}/{photos.length}</span> : null}
            </li>
          ))}
        </ul>
      </div>
      <div className="relative -mt-10 space-y-3 px-4 lg:-mt-16 lg:px-8">
        <div className="[&_*]:!text-fg">{breadcrumb}</div>
        {children}
      </div>
    </header>
  );
}

function BackdropHeader({ venueId, photos, cover, vars, variant, breadcrumb, children }: {
  venueId: string; photos: VenuePhoto[]; cover: VenuePhoto; vars: CSSProperties; variant: HeroVariant; breadcrumb: ReactNode; children: ReactNode;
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
      <div className="[&_*]:!text-fg">{breadcrumb}</div>
      {variant === 'A' ? <PhotoCard venueId={venueId} photo={cover} /> : null}
      {variant === 'D' ? <PhotoStrip venueId={venueId} photos={photos} /> : null}
      {children}
    </header>
  );
}

const MASK = {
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

export function PhotoLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-sm underline underline-offset-4">{children}</Link>;
}
