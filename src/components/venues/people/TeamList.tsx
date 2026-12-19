'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Notice, SectionTitle, Skeleton } from '@/components/ui/notice';
import { can, ROLE_LABEL, type Role, type TeamRole } from '@/lib/access';
import { api, errorMessage } from '@/lib/client/api';
import { useApi } from '@/lib/client/useApi';
import { LIST } from '@/components/home/CompetitionList';

interface Member { uid: string; name: string; role: Role }

/** The venue's team: who has which role, invites, and removal (managers remove front desk; owners remove anyone). */
export function TeamList({ venueId }: { venueId: string }) {
  const { data, error, reload, user } = useApi<{ role: Role; members: Member[] }>(`/api/venues/${venueId}/staff`);
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const invite = async (role: TeamRole) => {
    setMsg(null);
    try {
      const res = await api<{ path: string }>(`/api/venues/${venueId}/staff`, { body: { role } });
      const url = `${window.location.origin}${res.path}`;
      setLink(url);
      await navigator.clipboard.writeText(url).catch(() => undefined);
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };
  const remove = async (uid: string) => {
    setMsg(null);
    try {
      await api(`/api/venues/${venueId}/staff/${uid}`, { method: 'DELETE' });
      await reload();
    } catch (err) {
      setMsg(errorMessage(err));
    }
  };

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <Skeleton className="h-24" />;
  const mayRemove = (m: Member) => m.role !== 'owner' && (m.uid === user?.uid || can(data.role, m.role === 'manager' ? 'inviteManagers' : 'inviteStaff'));

  return (
    <section className="space-y-3">
      <SectionTitle>Team</SectionTitle>
      <p className="text-sm text-fg-2"><strong>Front desk</strong> take bookings and record cash. <strong>Managers</strong> also change prices and hours and see money. Everything is logged with who did it.</p>
      <ul className={LIST}>
        {data.members.map((m) => (
          <li key={m.uid} className="flex min-h-12 items-center gap-3 border-b border-border px-4 last:border-0 lg:px-3">
            <span className="min-w-0 flex-1 truncate">{m.uid === user?.uid ? 'You' : m.name || 'Team member'}</span>
            <span className="text-xs text-fg-3">{ROLE_LABEL[m.role]}</span>
            {mayRemove(m) ? <Button size="sm" variant="ghost" onClick={() => remove(m.uid)}>{m.uid === user?.uid ? 'Leave' : 'Remove'}</Button> : null}
          </li>
        ))}
      </ul>
      {can(data.role, 'inviteStaff') ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => invite('staff')}><Copy size={16} strokeWidth={1.5} aria-hidden /> Invite front desk</Button>
          {can(data.role, 'inviteManagers') ? <Button variant="secondary" onClick={() => invite('manager')}><Copy size={16} strokeWidth={1.5} aria-hidden /> Invite a manager</Button> : null}
        </div>
      ) : null}
      {link ? <Notice tone="success" title="Invite link copied">Send it on WhatsApp. It works once and expires in 7 days.<p className="mt-1 break-all font-mono text-xs">{link}</p></Notice> : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}
    </section>
  );
}
