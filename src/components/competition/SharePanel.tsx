'use client';

import { Check, Copy, ImageIcon, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/sheet';
import { track } from '@/lib/client/api';
import { COMP_POSTER_LABEL, compPosterTarget } from './PosterButton';
import { PosterSheet } from './PosterSheet';
import type { ShareInfo } from './ShareSheet';
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}


export default function SharePanel({ info, open, setOpen }: { info: ShareInfo; open: boolean; setOpen: (v: boolean) => void }) {
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [poster, setPoster] = useState<ShareInfo['posters'][number] | null>(null);

  useEffect(() => setOrigin(window.location.origin), []);
  const shortUrl = `${origin}/c/${info.joinCode}`;
  const joinUrl = `${origin}/j/${info.joinCode}`;
  const message = `🏆 ${info.name}: live table and fixtures: ${shortUrl}?s=wa`;

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      track('share_click', { channel: what });
      setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  };

  const showQr = async () => {
    const QR = await import('qrcode');
    setQr(await QR.toDataURL(info.canJoin ? joinUrl : shortUrl, { margin: 1, width: 240, color: { dark: '#0b0b0c', light: '#ffffff' } }));
    track('share_click', { channel: 'qr' });
  };

  return (
    <Sheet open={open} onOpenChange={setOpen} title="Share" description="Most groups share in WhatsApp.">
        <div className="space-y-3">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('share_click', { channel: 'whatsapp' })}
            className="flex h-12 w-full items-center justify-center gap-2 rounded border border-success/60 font-medium text-success hover:bg-success/10"
          >
            <WhatsAppIcon /> Share to WhatsApp
          </a>
          {info.posters.length ? (
            <section aria-label="Posters" className="rounded-md border border-border p-3">
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium"><ImageIcon size={14} strokeWidth={1.5} aria-hidden /> Posters for Status and groups</h3>
              <div className="flex flex-wrap gap-1.5">
                {info.posters.map((p) => (
                  <button key={p.kind} type="button" onClick={() => setPoster(p)} className="inline-flex h-10 items-center rounded-full border border-border-strong px-3 text-sm hover:bg-hover lg:h-8">
                    {p.kind === 'fixtures' ? 'This round’s fixtures' : p.kind === 'results' ? 'Latest results' : COMP_POSTER_LABEL[p.kind]}
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => copy('link', shortUrl)}>
              {copied === 'link' ? <Check size={16} aria-hidden /> : <Copy size={16} strokeWidth={1.5} aria-hidden />}
              {copied === 'link' ? 'Copied' : 'Copy link'}
            </Button>
            <Button variant="secondary" onClick={() => copy('text', `${info.name}\n${info.textTable}\n${shortUrl}`)}>
              {copied === 'text' ? <Check size={16} aria-hidden /> : <Copy size={16} strokeWidth={1.5} aria-hidden />}
              {copied === 'text' ? 'Copied' : 'Copy as text'}
            </Button>
          </div>

          <div className="rounded-md border border-border p-4 text-center">
            <p className="text-2xs font-medium uppercase text-fg-3">{info.canJoin ? 'Join code' : 'Code'}</p>
            <p className="mt-1 font-mono text-2xl font-semibold tracking-[0.2em] text-fg">{info.joinCode}</p>
            <p className="mt-1 text-xs text-fg-3">
              {info.canJoin ? <>Players open <span className="text-fg-2">{origin.replace(/^https?:\/\//, '')}/j</span> and type this code.</> : 'Anyone can open this competition with the code.'}
            </p>
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt={`QR code for ${info.name}`} width={200} height={200} className="mx-auto mt-3 rounded bg-white p-2" />
            ) : (
              <Button variant="ghost" size="sm" className="mt-2" onClick={showQr}>
                <QrCode size={16} strokeWidth={1.5} aria-hidden /> Show QR code
              </Button>
            )}
          </div>
        </div>
        {poster ? (
        <PosterSheet
          open
          onOpenChange={(o) => !o && setPoster(null)}
          target={compPosterTarget({ slug: info.slug, joinCode: info.joinCode, name: info.name, kind: poster.kind, version: poster.version, alt: poster.alt, venueId: info.venueId })}
        />
      ) : null}
    </Sheet>
  );
}
