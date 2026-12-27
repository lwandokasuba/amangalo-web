/* Weekly numbers for the venue pilot: how bookings came in, how fast requests
 * were answered, and how many online bookings had a deposit. Read only.
 *
 *   node scripts/pilot-report.mjs --project amangalo-app --venue SLUG [--weeks 4]
 *
 * Uses your gcloud application-default credentials. */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1];
};
const projectId = arg('project');
const slug = arg('venue');
const weeks = Number(arg('weeks') ?? 4);
if (!projectId || !slug || !(weeks > 0)) {
  console.error('Usage: node scripts/pilot-report.mjs --project ID --venue SLUG [--weeks 4]');
  process.exit(1);
}

initializeApp({ projectId });
const db = getFirestore();
const venueId = (await db.collection('venueSlugs').doc(slug).get()).data()?.venueId;
if (!venueId) {
  console.error(`No venue called ${slug}.`);
  process.exit(1);
}

const now = Date.now();
const since = now - weeks * WEEK;
const snap = await db.collection('venues').doc(venueId).collection('bookings').where('createdAt', '>=', since)
  .select('kind', 'createdAt', 'source', 'status', 'holdExpiresAt', 'paid', 'history').get();
const bookings = snap.docs.map((d) => d.data()).filter((b) => b.kind === 'booking');

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)] : null);
/** Minutes from the request to the venue's accept or decline; null while unanswered. */
const answerMinutes = (b) => {
  const reply = b.history.find((h) => h.action === 'accepted' || h.action === 'declined');
  return reply ? Math.round((reply.at - b.createdAt) / 60000) : null;
};
/** The cron marks these expired; until it runs they still say pending. */
const holdRanOut = (b) => b.status === 'expired' || (b.status === 'pending' && (b.holdExpiresAt ?? Infinity) <= now);

console.table(Array.from({ length: weeks }, (_, i) => {
  const from = since + i * WEEK;
  const made = bookings.filter((b) => b.createdAt >= from && b.createdAt < from + WEEK);
  const count = (...sources) => made.filter((b) => sources.includes(b.source)).length;
  const online = made.filter((b) => b.source === 'online');
  return {
    'week from': new Date(from).toISOString().slice(0, 10),
    online: online.length,
    'phone or WhatsApp': count('phone', 'whatsapp'),
    'walk-in': count('walk_in'),
    regulars: count('series'),
    'unanswered requests': online.filter((b) => holdRanOut(b) && answerMinutes(b) === null).length,
    'median minutes to answer': median(online.map(answerMinutes).filter((m) => m !== null)) ?? '-',
    'online with money paid': online.filter((b) => b.paid > 0).length,
    'no-shows': made.filter((b) => b.status === 'no_show').length,
  };
}));
