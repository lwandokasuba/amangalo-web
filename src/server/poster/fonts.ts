import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** OFL fonts bundled for posters (see fonts/OFL-*.txt). Read once per server instance. */
const DIR = path.join(process.cwd(), 'src/server/poster/fonts');
type Font = { name: string; data: Buffer; weight: 400 | 500 | 700 | 800; style: 'normal' };
let cache: Promise<Font[]> | null = null;

export function posterFonts(): Promise<Font[]> {
  cache ??= Promise.all([
    readFile(path.join(DIR, 'anton-latin-400-normal.woff')).then((data) => ({ name: 'Anton', data, weight: 400 as const, style: 'normal' as const })),
    ...([500, 700, 800] as const).map((w) => readFile(path.join(DIR, `inter-latin-${w}-normal.woff`)).then((data) => ({ name: 'Inter', data, weight: w, style: 'normal' as const }))),
  ]).catch((err) => { cache = null; throw err; });
  return cache;
}
