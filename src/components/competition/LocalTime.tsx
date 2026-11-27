'use client';

import { useEffect, useState } from 'react';

const SERVER_TZ = 'Africa/Lusaka';

function format(ms: number, mode: 'datetime' | 'time' | 'relative', tz?: string) {
  const d = new Date(ms);
  if (mode === 'time') return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
  if (mode === 'relative') {
    const diff = Math.round((ms - Date.now()) / 60000);
    const abs = Math.abs(diff);
    const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    if (abs < 60) return rtf.format(diff, 'minute');
    if (abs < 60 * 24) return rtf.format(Math.round(diff / 60), 'hour');
    return rtf.format(Math.round(diff / 1440), 'day');
  }
  return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz });
}

/** Renders in Lusaka time on the server, then the viewer's own time zone. */
export function LocalTime({ ms, mode = 'datetime', className }: { ms: number; mode?: 'datetime' | 'time' | 'relative'; className?: string }) {
  const [text, setText] = useState(() => format(ms, mode === 'relative' ? 'datetime' : mode, SERVER_TZ));
  useEffect(() => setText(format(ms, mode)), [ms, mode]);
  return <time dateTime={new Date(ms).toISOString()} className={className} suppressHydrationWarning>{text}</time>;
}
