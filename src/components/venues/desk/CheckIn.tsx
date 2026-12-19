'use client';

import { useState } from 'react';
import { CircleAlert, CircleCheck, Search } from 'lucide-react';
import { api, errorMessage, QueuedError } from '@/lib/client/api';
import { MEMBER_STATUS_TEXT, searchMembers, type MemberStatus } from '@/lib/venues';
import { cn } from '@/lib/cn';
import { MemberStatusPill } from '../people/MembersList';
import { useMembers } from '../people/useMembers';
import { newRequestId } from '../useVenueLive';

interface Done { id: string; name: string; status: MemberStatus; queued: boolean; at: number }

/**
 * Today: find a member by name and check them in. Works from the saved member
 * list when offline; check-ins wait in the outbox and count at the time they happened.
 */
export default function CheckIn({ venueId }: { venueId: string }) {
  const { data, offline } = useMembers(venueId);
  const [q, setQ] = useState('');
  const [done, setDone] = useState<Done[]>([]);
  const [error, setError] = useState<string | null>(null);
  const results = data ? searchMembers(data.members, q) : [];

  const checkIn = async (memberId: string, name: string, status: MemberStatus) => {
    setError(null);
    setQ('');
    const at = Date.now();
    const entry = { id: newRequestId(), name, status, queued: false, at };
    try {
      await api(`/api/venues/${venueId}/checkins`, { body: { requestId: entry.id, memberId, at }, queueOffline: true });
    } catch (err) {
      if (!(err instanceof QueuedError)) {
        setError(errorMessage(err));
        return;
      }
      entry.queued = true;
    }
    setDone((d) => [entry, ...d].slice(0, 6));
  };

  return (
    <section aria-label="Check-in" className="space-y-2 rounded-md border border-border p-3">
      <h2 className="flex items-center justify-between text-sm">
        <span className="font-semibold">Check-in</span>
        {offline ? <span className="text-xs text-fg-3">Offline: saved list</span> : null}
      </h2>
      <label className="relative block">
        <span className="sr-only">Member name or phone</span>
        <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or phone" autoComplete="off"
          className="h-12 w-full rounded border border-border-control bg-transparent pl-9 pr-3 placeholder:text-fg-3 focus:border-accent focus:outline-none" />
      </label>
      {q.trim() ? (
        results.length ? (
          <ul className="divide-y divide-border rounded border border-border">
            {results.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => void checkIn(m.id, m.name, m.status)} className="flex min-h-12 w-full items-center gap-3 px-3 text-left hover:bg-hover">
                  <span className="min-w-0 flex-1 truncate font-medium">{m.name}</span>
                  <MemberStatusPill m={m} />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="px-1 text-sm text-fg-3">No member matches “{q}”.</p>
      ) : null}
      {error ? <p role="alert" className="text-sm text-live">{error}</p> : null}
      {done.length ? (
        <ul aria-live="polite" className="space-y-1 text-sm">
          {done.map((d) => {
            const ok = d.status === 'active' || d.status === 'due_soon';
            return (
              <li key={d.id} className={cn('flex items-center gap-2', ok ? 'text-fg' : 'text-warning')}>
                {ok ? <CircleCheck size={16} aria-hidden className="text-success" /> : <CircleAlert size={16} aria-hidden />}
                <span className="truncate">{d.name} in{ok ? '' : ` · ${MEMBER_STATUS_TEXT[d.status].label.toLowerCase()}, ask them to renew`}{d.status === 'due_soon' ? ' · due soon' : ''}{d.queued ? ' · sends when online' : ''}</span>
                <span className="ml-auto shrink-0 text-xs text-fg-3 tnum">{new Date(d.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
