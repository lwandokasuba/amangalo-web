/**
 * Source rectangle that makes an image cover a frame, like CSS object-fit: cover.
 * `focusY` (0 = top, 1 = bottom) picks which part of a tall photo stays in view.
 */
export function coverRect(srcW: number, srcH: number, dstW: number, dstH: number, focusY = 0.5) {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const sw = dstW / scale;
  const sh = dstH / scale;
  const f = Math.min(1, Math.max(0, focusY));
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) * f, sw, sh };
}
