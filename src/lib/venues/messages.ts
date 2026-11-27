import { formatKwacha } from './pricing';
import { fmtDate, fmtRange } from './time';
import type { Booking, Venue } from './types';

/** Digits-only international number for wa.me (Zambian local numbers get 260). */
export function normalizePhone(raw: string | null | undefined, defaultCountry = '260'): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return digits.length >= 8 ? digits : null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 10) digits = defaultCountry + digits.slice(1);
  else if (digits.length === 9 && /^[79]/.test(digits)) digits = defaultCountry + digits;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

export function waLink(phone: string | null, text: string): string {
  const n = normalizePhone(phone);
  return `https://wa.me/${n ?? ''}?text=${encodeURIComponent(text)}`;
}

type V = Pick<Venue, 'name' | 'courts' | 'payTo'>;
type B = Pick<Booking, 'courtId' | 'date' | 'startMin' | 'endMin' | 'price' | 'depositDue' | 'paid' | 'code' | 'customerName'>;

function where(v: V, b: B) {
  const court = v.courts.find((c) => c.id === b.courtId)?.name ?? 'Court';
  return `${v.name}, ${court}. ${fmtDate(b.date)}, ${fmtRange(b.startMin, b.endMin)}`;
}

export function confirmationText(v: V, b: B, link: string): string {
  const owed = Math.max(0, b.price - b.paid);
  const pay = owed > 0
    ? b.depositDue > b.paid
      ? ` Deposit ${formatKwacha(b.depositDue - b.paid)}${v.payTo ? ` to ${v.payTo}` : ''}, ref ${b.code}.`
      : ` ${formatKwacha(owed)} to pay at the venue.`
    : ' Paid in full.';
  return `✅ Booked: ${where(v, b)}. ${formatKwacha(b.price)}.${pay} Details: ${link}`;
}

export function requestText(v: V, b: B, link: string): string {
  return `Hi ${v.name}, I've requested ${where(v, b)} (ref ${b.code}) on Amangalo. ${link}`;
}

export function cancelText(v: V, b: B, reason: string | null): string {
  return `❌ Cancelled: ${where(v, b)}.${reason ? ` Reason: ${reason}.` : ''} Sorry for the trouble. Reply to rebook.`;
}

export function reminderText(v: V, b: B, link: string): string {
  return `⏰ Reminder: ${where(v, b)}. See you there! ${link}`;
}

export function teamShareText(v: V, b: B, link: string): string {
  return `⚽ We're on at ${where(v, b)}. ${formatKwacha(b.price)} between us. ${link}`;
}

function icsDate(ms: number) {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function icsEscape(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, '\\n');
}

export function bookingIcs(v: Pick<Venue, 'name' | 'address' | 'courts'>, b: Pick<Booking, 'id' | 'courtId' | 'startAt' | 'endAt' | 'code'>, link: string): string {
  const court = v.courts.find((c) => c.id === b.courtId)?.name ?? 'Court';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Amangalo//Bookings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${b.id}@amangalo`,
    `DTSTAMP:${icsDate(Date.now())}`,
    `DTSTART:${icsDate(b.startAt)}`,
    `DTEND:${icsDate(b.endAt)}`,
    `SUMMARY:${icsEscape(`${court} at ${v.name}`)}`,
    `LOCATION:${icsEscape(v.address || v.name)}`,
    `DESCRIPTION:${icsEscape(`Booking ${b.code}. ${link}`)}`,
    `URL:${link}`,
    'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', 'DESCRIPTION:Court booking', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

/** Zambian mobile network from the number prefix (096/076 MTN, 097/077 Airtel, 095/075 Zamtel). */
export function guessNetwork(raw: string | null | undefined): 'mtn' | 'airtel' | 'zamtel' | null {
  const n = normalizePhone(raw);
  if (!n || !n.startsWith('260')) return null;
  const p = n.slice(3, 5);
  if (p === '96' || p === '76') return 'mtn';
  if (p === '97' || p === '77') return 'airtel';
  if (p === '95' || p === '75') return 'zamtel';
  return null;
}
