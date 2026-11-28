/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from 'react';
import type { BadgeShape } from '@/lib/poster/monogram';
import type { PosterTeam } from '@/lib/poster/model';

/** Satori needs display:flex on every element with more than one child; this keeps it terse. */
export const flex = (s: CSSProperties = {}): CSSProperties => ({ display: 'flex', ...s });
export const abs = (s: CSSProperties = {}): CSSProperties => ({ position: 'absolute', display: 'flex', ...s });

export const INK = '#0b0b0c';
export const GOLD = '#E5A50A';
export const MUTED = '#a1a1aa';

const SHAPE: Record<BadgeShape, (p: Record<string, unknown>) => ReactNode> = {
  circle: (p) => <circle cx="50" cy="50" r="47" {...p} />,
  shield: (p) => <path d="M50 3 L93 15 V47 C93 73 74 89 50 97 C26 89 7 73 7 47 V15 Z" {...p} />,
  hex: (p) => <polygon points="50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5" {...p} />,
  square: (p) => <rect x="5" y="5" width="90" height="90" rx="20" {...p} />,
};

/** Generic geometric badge with the team's monogram: never resembles a real crest. */
export function Badge({ team, size, ring }: { team: PosterTeam; size: number; ring?: string }) {
  const shape = SHAPE[team.shape];
  const id = `b${team.id.replace(/[^a-z0-9]/gi, '')}${Math.round(size)}`;
  return (
    <div style={flex({ position: 'relative', width: size, height: size, opacity: team.dim ? 0.55 : 1 })}>
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute', left: 0, top: 0 }}>
        <defs>
          <clipPath id={id}>{shape({})}</clipPath>
        </defs>
        {shape({ fill: team.kit.bg })}
        <polygon points="100,0 100,100 0,100" fill="rgba(0,0,0,0.14)" clipPath={`url(#${id})`} />
        {shape({ fill: 'none', stroke: ring ?? (team.kit.ring ? 'rgba(255,255,255,0.7)' : team.kit.fg), strokeOpacity: ring ? 1 : team.kit.ring ? 1 : 0.35, strokeWidth: ring ? 5 : 3 })}
      </svg>
      <div style={abs({ left: 0, top: 0, width: size, height: size, alignItems: 'center', justifyContent: 'center', fontFamily: 'Anton', fontSize: size * (team.mono.length > 1 ? 0.4 : 0.5), color: team.kit.fg, letterSpacing: size * 0.01, paddingTop: size * 0.02 })}>
        {team.mono}
      </div>
    </div>
  );
}

/** The Amangalo mark (same path as the app icon). */
export function Mark({ size }: { size: number }) {
  return (
    <div style={flex({ width: size, height: size, background: GOLD, borderRadius: size * 0.22 })}>
      <svg width={size} height={size} viewBox="0 0 24 24">
        <path d="M6 7h4v4h4M6 17h4v-4M14 11v2h4" stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Footer({ text, u, color = MUTED, style }: { text: string; u: number; color?: string; style?: CSSProperties }) {
  return (
    <div style={flex({ alignItems: 'center', gap: 16 * u, ...style })}>
      <Mark size={44 * u} />
      <div style={flex({ fontFamily: 'Inter', fontWeight: 500, fontSize: 28 * u, color })}>{text}</div>
    </div>
  );
}

/** Diagonal hairline texture (Satori has no repeating gradients, so it's an SVG pattern). */
export function Lines({ w, h, color = 'rgba(255,255,255,0.07)', gap = 14, angle = 25, id = 'ln' }: { w: number; h: number; color?: string; gap?: number; angle?: number; id?: string }) {
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <defs>
        <pattern id={id} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform={`rotate(${angle})`}>
          <rect width={Math.max(1, gap * 0.15)} height={gap} fill={color} />
        </pattern>
      </defs>
      <rect width={w} height={h} fill={`url(#${id})`} />
    </svg>
  );
}

export function Grid({ w, h, pitch, color }: { w: number; h: number; pitch: number; color: string }) {
  return (
    <svg width={w} height={h} style={{ position: 'absolute', left: 0, top: 0 }}>
      <defs>
        <pattern id="grid" width={pitch} height={pitch} patternUnits="userSpaceOnUse">
          <path d={`M ${pitch} 0 L 0 0 0 ${pitch}`} fill="none" stroke={color} strokeWidth={1} />
        </pattern>
      </defs>
      <rect width={w} height={h} fill="url(#grid)" />
    </svg>
  );
}

/** Multi-line name, already fitted (see fitText). */
export function Name({ lines, size, color, align = 'left', dim, family = 'Anton', weight = 400, lineHeight = 0.95, style }: {
  lines: string[]; size: number; color: string; align?: 'left' | 'right' | 'center'; dim?: boolean; family?: string; weight?: number; lineHeight?: number; style?: CSSProperties;
}) {
  return (
    <div style={flex({ flexDirection: 'column', alignItems: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center', opacity: dim ? 0.55 : 1, ...style })}>
      {lines.map((l, i) => (
        <div key={i} style={flex({ fontFamily: family, fontWeight: weight, fontSize: size, lineHeight, color, whiteSpace: 'nowrap' })}>{l}</div>
      ))}
    </div>
  );
}

export function Chip({ text, u, bg = '#f4f4f5', fg = INK, style }: { text: string; u: number; bg?: string; fg?: string; style?: CSSProperties }) {
  return (
    <div style={flex({ alignSelf: 'center', background: bg, color: fg, fontFamily: 'Inter', fontWeight: 800, fontSize: 28 * u, letterSpacing: 2 * u, padding: `${10 * u}px ${26 * u}px`, borderRadius: 999, ...style })}>{text}</div>
  );
}
