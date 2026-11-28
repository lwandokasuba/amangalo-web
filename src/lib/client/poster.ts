'use client';

import { coverRect } from '@/lib/poster/cover';

export interface Backdrop { src: string; focusY: number }

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

/**
 * The shareable JPEG: the chosen photo drawn full-bleed (cover crop), then the poster PNG
 * over it. Photo-mode posters carry their own dark scrim, so text stays readable.
 * Everything happens on the phone; a custom photo is never uploaded.
 */
export async function composePoster(posterUrl: string, backdrop: Backdrop | null): Promise<Blob> {
  const poster = await loadImage(posterUrl);
  const canvas = document.createElement('canvas');
  canvas.width = poster.naturalWidth;
  canvas.height = poster.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (backdrop) {
    const photo = await loadImage(backdrop.src);
    const r = coverRect(photo.naturalWidth, photo.naturalHeight, canvas.width, canvas.height, backdrop.focusY);
    ctx.drawImage(photo, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(poster, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode'))), 'image/jpeg', 0.88));
}

/** Opens the phone's share sheet with the image (WhatsApp Status, Instagram, Facebook…). */
export async function shareImage(file: File, text: string): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const data = { files: [file], text };
  if (typeof navigator === 'undefined' || !navigator.canShare?.(data)) return 'unsupported';
  try {
    await navigator.share(data);
    return 'shared';
  } catch (err) {
    return (err as Error).name === 'AbortError' ? 'cancelled' : 'unsupported';
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'poster';
