'use client';

/**
 * Resizes a picked photo in the browser so phones upload ~250 KB instead of
 * a 5 MB camera file. Produces large + medium renditions, a ~24px placeholder
 * (data URL) and the average colour.
 */
export interface ProcessedPhoto {
  lg: Blob;
  md: Blob;
  th: Blob;
  lqip: string;
  color: string;
  w: number;
  h: number;
}

async function load(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch { /* fall through */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(src: ImageBitmap | HTMLImageElement, maxW: number, square = false) {
  const sw = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const sh = 'naturalHeight' in src ? src.naturalHeight : src.height;
  // Crop very tall/wide pictures to between 3:4 and 2:1 so heroes stay sensible.
  const ratio = square ? 1 : Math.min(2, Math.max(0.75, sw / sh));
  const cw = Math.min(sw, sh * ratio);
  const ch = cw / ratio;
  const w = Math.min(maxW, Math.round(cw));
  const h = Math.round(w / ratio);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  // Some browsers can't encode WebP and silently return PNG: fall back to JPEG.
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b && b.type === 'image/webp') resolve(b);
      else canvas.toBlob((j) => (j ? resolve(j) : reject(new Error('encode'))), 'image/jpeg', Math.min(0.85, quality + 0.07));
    }, 'image/webp', quality);
  });
}

async function fit(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob> {
  for (const q of [0.78, 0.68, 0.58, 0.48]) {
    const b = await toBlob(canvas, q);
    if (b.size <= maxBytes) return b;
  }
  throw new Error('That photo is too detailed to compress. Try another one.');
}

export async function processPhoto(file: File, limits: { lg: number; md: number; th: number }): Promise<ProcessedPhoto> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file.');
  const src = await load(file);
  const lgCanvas = draw(src, 1600);
  const mdCanvas = draw(src, 800);
  const thCanvas = draw(src, 160, true);
  const tiny = draw(src, 24);
  const ctx = tiny.getContext('2d')!;
  const px = ctx.getImageData(0, 0, tiny.width, tiny.height).data;
  let r = 0; let g = 0; let b = 0;
  for (let i = 0; i < px.length; i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; }
  const n = px.length / 4;
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  const lqip = tiny.toDataURL('image/webp', 0.5).startsWith('data:image/webp') ? tiny.toDataURL('image/webp', 0.5) : tiny.toDataURL('image/jpeg', 0.5);
  const [lg, md, th] = await Promise.all([fit(lgCanvas, limits.lg), fit(mdCanvas, limits.md), fit(thCanvas, limits.th)]);
  if ('close' in src) src.close();
  return { lg, md, th, lqip, color: `#${hex(r)}${hex(g)}${hex(b)}`, w: lgCanvas.width, h: lgCanvas.height };
}
