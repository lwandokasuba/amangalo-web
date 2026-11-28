import 'server-only';
import { ImageResponse } from 'next/og';
import type { PosterModel, PosterSize, PosterStyle } from '@/lib/poster/model';
import { PHOTO_STYLES } from '@/lib/poster/model';
import { posterFonts } from './fonts';
import { frameFor } from './frame';
import { Floodlight } from './templates/floodlight';
import { ChampionCard, ListCard } from './templates/lists';
import { Split } from './templates/split';
import { Terrace } from './templates/terrace';

export async function renderPoster(model: PosterModel, opts: { style: PosterStyle; size: PosterSize; hd: boolean; photo: boolean; cache: string }) {
  const f = frameFor(opts.size, opts.hd);
  // Photo mode leaves the background transparent; the phone draws the photo underneath.
  const photo = opts.photo && PHOTO_STYLES.includes(opts.style) && opts.size !== 'og';
  const paper = opts.style === 'terrace';
  let el: JSX.Element;
  if (model.type === 'match') {
    el = opts.style === 'floodlight' ? <Floodlight m={model} f={f} photo={photo} />
      : opts.style === 'terrace' ? <Terrace m={model} f={f} />
        : <Split m={model} f={f} photo={photo} />;
  } else if (model.type === 'list') {
    el = <ListCard m={model} f={f} paper={paper} photo={photo} />;
  } else {
    el = <ChampionCard m={model} f={f} paper={paper} photo={photo} />;
  }
  return new ImageResponse(el, {
    width: f.w,
    height: f.h,
    fonts: await posterFonts(),
    headers: { 'cache-control': opts.cache, 'x-poster-alt': encodeURIComponent(model.alt).slice(0, 500) },
  });
}
