/** Display time zone for server-rendered times. Posters are static images, so the zone is printed. */
export const SERVER_TZ = 'Africa/Lusaka';
export const SERVER_TZ_LABEL = 'CAT';

/** { date: 'SAT 5 DEC', time: '15:00 CAT' } */
export function formatKickoff(ms: number, timeZone = SERVER_TZ, label = SERVER_TZ_LABEL): { date: string; time: string } {
  const d = new Date(ms);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone, ...o }).format(d);
  const date = `${part({ weekday: 'short' })} ${part({ day: 'numeric' })} ${part({ month: 'short' })}`.toUpperCase();
  const time = `${part({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })} ${label}`;
  return { date, time };
}
