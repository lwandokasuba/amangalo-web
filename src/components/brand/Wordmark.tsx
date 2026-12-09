import { useId } from 'react';
import { cn } from '@/lib/cn';
import { LOGO_GLYPHS, LOGO_LETTERS, LOGO_NEIGHBOURS, LOGO_SLOTS, type LogoSport } from './logoArt';

/**
 * The Amangalo logo: "am" beside a 2×2 grid of sport symbols, with `sport` highlighted in gold in the
 * bottom-right slot. Mono parts use currentColor, so it follows the theme. Size it by height (e.g. `h-5`).
 */
export function Wordmark({ sport = 'football', className }: { sport?: LogoSport; className?: string }) {
  const id = useId().replace(/:/g, ''); // colons break url(#…) references in some browsers
  const symbols = [...LOGO_NEIGHBOURS[sport], sport];
  return (
    <svg viewBox="0 0 339 100" role="img" aria-label="Amangalo" className={cn('h-5 w-auto shrink-0', className)}>
      {LOGO_LETTERS}
      {symbols.map((s, i) => (
        <g
          key={s}
          transform={`translate(${LOGO_SLOTS[i][0]} ${LOGO_SLOTS[i][1]}) scale(1.76)`}
          className={i === 3 ? 'text-accent' : undefined}
        >
          {LOGO_GLYPHS[s](`${id}${s}`)}
        </g>
      ))}
    </svg>
  );
}
