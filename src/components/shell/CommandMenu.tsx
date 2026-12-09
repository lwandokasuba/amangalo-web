'use client';

import { Command } from 'cmdk';
import * as Dialog from '@radix-ui/react-dialog';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Compass, Home, Keyboard, LayoutList, Moon, Plus, Search, Sun, Trophy } from 'lucide-react';
import { getFollows, KEYS, store } from '@/lib/client/storage';
import { applyTheme } from '@/lib/client/theme';

interface Result { id: string; slug: string; name: string }

const SHORTCUTS: [string, string][] = [
  ['⌘ K', 'Open command menu'],
  ['C', 'Create a competition'],
  ['G then H / B / V / Y', 'Go to Home, Browse, Venues, Yours'],
  ['J / K', 'Move down / up a list'],
  ['Enter', 'Open the selected row'],
  ['E', 'Enter result for the selected match'],
  ['S', 'Share this competition'],
  ['?', 'Show shortcuts'],
];

function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)));
}

/** ⌘K menu plus single-key shortcuts. Desktop with a fine pointer only (loaded lazily). */
export default function CommandMenu() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const pendingG = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
        return;
      }
      if (open || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const key = e.key.toLowerCase();
      if (pendingG.current) {
        pendingG.current = false;
        const dest = { h: '/', b: '/competitions', v: '/venues', y: '/dashboard' }[key];
        if (dest) { e.preventDefault(); router.push(dest); }
        return;
      }
      if (key === 'g') { pendingG.current = true; setTimeout(() => { pendingG.current = false; }, 1200); return; }
      if (key === 'c') { e.preventDefault(); router.push('/competitions/new'); return; }
      if (e.key === '?') { e.preventDefault(); setHelp(true); return; }
      if (key === 's') {
        const share = document.querySelector<HTMLElement>('[data-shortcut="s"]');
        if (share) { e.preventDefault(); share.click(); }
        return;
      }
      const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')];
      if (!rows.length) return;
      const idx = rows.findIndex((r) => r === document.activeElement || r.contains(document.activeElement));
      if (key === 'j' || key === 'k') {
        e.preventDefault();
        const next = key === 'j' ? Math.min(rows.length - 1, idx + 1) : Math.max(0, idx < 0 ? 0 : idx - 1);
        rows[next].focus();
        rows[next].scrollIntoView({ block: 'nearest' });
      } else if (key === 'e' && idx >= 0) {
        const href = rows[idx].dataset.editHref;
        if (href) { e.preventDefault(); router.push(href); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, router]);

  useEffect(() => {
    if (!open || query.trim().length < 2) { setResults([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/competitions?q=${encodeURIComponent(query.trim())}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: { items?: Result[] }) => setResults(d.items ?? []))
        .catch(() => undefined);
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [open, query]);

  const go = (href: string) => { setOpen(false); setQuery(''); router.push(href); };
  const follows = getFollows();
  const item = 'flex h-9 cursor-pointer items-center gap-2 rounded px-2 text-sm text-fg-2 aria-selected:bg-hover aria-selected:text-fg';
  const icon = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const;

  return (
    <>
      <Command.Dialog
        open={open}
        onOpenChange={setOpen}
        label="Command menu"
        overlayClassName="fixed inset-0 z-40 bg-black/50"
        contentClassName="fixed left-1/2 top-[18%] z-50 w-[560px] -translate-x-1/2 overflow-hidden rounded-lg border border-border-strong bg-elevated shadow-pop"
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search {...icon} className="text-fg-3" />
          <Command.Input value={query} onValueChange={setQuery} placeholder="Search competitions or type a command…" className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-3" />
          <kbd className="text-2xs text-fg-3">ESC</kbd>
        </div>
        <Command.List className="max-h-[360px] overflow-y-auto p-2">
          <Command.Empty className="px-2 py-6 text-center text-sm text-fg-3">No results.</Command.Empty>
          {results.length ? (
            <Command.Group heading="Competitions" className="text-2xs text-fg-3 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:uppercase">
              {results.map((r) => (
                <Command.Item key={r.id} value={`comp ${r.name} ${r.id}`} onSelect={() => go(`/competitions/${r.slug}`)} className={item}>
                  <Trophy {...icon} /> {r.name}
                </Command.Item>
              ))}
            </Command.Group>
          ) : null}
          <Command.Group heading="Actions" className="text-2xs text-fg-3 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:uppercase">
            <Command.Item onSelect={() => go('/competitions/new')} className={item}><Plus {...icon} /> Create competition <kbd className="ml-auto text-2xs">C</kbd></Command.Item>
            <Command.Item onSelect={() => go('/')} className={item}><Home {...icon} /> Go to Home <kbd className="ml-auto text-2xs">G H</kbd></Command.Item>
            <Command.Item onSelect={() => go('/competitions')} className={item}><Compass {...icon} /> Browse competitions <kbd className="ml-auto text-2xs">G B</kbd></Command.Item>
            <Command.Item onSelect={() => go('/venues')} className={item}><Compass {...icon} /> Find a court <kbd className="ml-auto text-2xs">G V</kbd></Command.Item>
            <Command.Item onSelect={() => go('/venues/new')} className={item}><Plus {...icon} /> List your venue</Command.Item>
            <Command.Item onSelect={() => go('/dashboard')} className={item}><LayoutList {...icon} /> Your competitions <kbd className="ml-auto text-2xs">G Y</kbd></Command.Item>
            <Command.Item onSelect={() => { const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; store.set(KEYS.theme, next); applyTheme(next); setOpen(false); }} className={item}>
              <Sun {...icon} className="hidden [[data-theme=dark]_&]:block" /><Moon {...icon} className="hidden [[data-theme=light]_&]:block" /> Switch theme
            </Command.Item>
            <Command.Item onSelect={() => { setOpen(false); setHelp(true); }} className={item}><Keyboard {...icon} /> Keyboard shortcuts <kbd className="ml-auto text-2xs">?</kbd></Command.Item>
          </Command.Group>
          {follows.length ? (
            <Command.Group heading="Following" className="text-2xs text-fg-3 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:uppercase">
              {follows.slice(0, 8).map((f) => (
                <Command.Item key={f.id} value={`follow ${f.name} ${f.id}`} onSelect={() => go(`/competitions/${f.slug}`)} className={item}>
                  <Trophy {...icon} /> {f.name}
                </Command.Item>
              ))}
            </Command.Group>
          ) : null}
        </Command.List>
      </Command.Dialog>

      <Dialog.Root open={help} onOpenChange={setHelp}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border-strong bg-elevated p-4 shadow-pop">
            <Dialog.Title className="mb-3 text-md font-semibold">Keyboard shortcuts</Dialog.Title>
            <Dialog.Description className="sr-only">Shortcuts available on desktop</Dialog.Description>
            <dl className="space-y-1">
              {SHORTCUTS.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between border-b border-border py-1.5 text-sm last:border-0">
                  <dt className="text-fg-2">{v}</dt>
                  <dd><kbd className="rounded border border-border-strong px-1.5 py-0.5 text-2xs text-fg">{k}</kbd></dd>
                </div>
              ))}
            </dl>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
