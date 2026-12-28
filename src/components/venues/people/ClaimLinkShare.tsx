'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { waLink } from '@/lib/venues/messages';

/** A member's claim link: send on WhatsApp, or copy. */
export function ClaimLinkShare({ link, phone, name, venueName }: { link: string; phone: string | null; name: string; venueName: string }) {
  const [copied, setCopied] = useState(false);
  const text = `Hi ${name.split(' ')[0]}, your ${venueName} membership is ready. Open this to keep it on your phone: ${link}`;
  return (
    <div className="space-y-2">
      <p className="break-all rounded border border-border bg-surface p-2 font-mono text-xs">{link}</p>
      <div className="flex flex-wrap gap-2">
        <a href={waLink(phone, text)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center rounded border border-success/60 px-3 text-sm font-semibold text-success">Send on WhatsApp</a>
        <Button variant="secondary" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => undefined)}>
          <Copy size={16} aria-hidden /> {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
    </div>
  );
}
