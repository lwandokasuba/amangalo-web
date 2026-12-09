'use client';

import { useEffect } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatKwacha } from '@/lib/venues/pricing';
import { fmtDate, fmtRange } from '@/lib/venues/time';

/** Sticky summary above the tab bar: what you picked, the total, a stepper and the CTA. */
export function SelectionBar({ title, date, start, end, price, deposit, cta, canGrow, growReason, canShrink, onGrow, onShrink, onClear, onContinue, notice }: {
  title: string;
  date: string;
  start: number;
  end: number;
  price: number;
  deposit: number;
  cta: string;
  canGrow: boolean;
  growReason: string | null;
  canShrink: boolean;
  onGrow: () => void;
  onShrink: () => void;
  onClear: () => void;
  onContinue: () => void;
  notice?: string | null;
}) {
  useEffect(() => {
    document.body.dataset.bar = '1';
    return () => { delete document.body.dataset.bar; };
  }, []);
  const mins = end - start;
  const dur = mins % 60 === 0 ? `${mins / 60} h` : `${(mins / 60).toFixed(1)} h`;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-30 border-t border-border bg-elevated px-4 py-3 shadow-pop lg:sticky lg:bottom-4 lg:mt-4 lg:rounded-md lg:border"
    >
      <div className="mx-auto flex max-w-[960px] flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{title} · {fmtDate(date)} · <span className="tnum">{fmtRange(start, end)}</span></p>
            <p className="text-xs text-fg-3">{notice ?? (deposit > 0 ? `${formatKwacha(deposit)} deposit to secure it` : growReason && !canGrow ? growReason : 'Tap below the selection to add time')}</p>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-md font-semibold tnum">{formatKwacha(price)}</span>
            <button type="button" onClick={onClear} aria-label="Clear selection" className="-mr-2 inline-flex h-9 w-9 items-center justify-center rounded text-fg-3 hover:bg-hover"><X size={16} /></button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded border border-border-strong" role="group" aria-label="Duration">
            <button type="button" onClick={onShrink} disabled={!canShrink} aria-label="Shorter" className="inline-flex h-12 w-12 items-center justify-center disabled:opacity-40 lg:h-10 lg:w-10"><Minus size={16} /></button>
            <span className="w-12 text-center text-sm font-medium tnum" aria-label={`Duration ${dur}`}>{dur}</span>
            <button type="button" onClick={onGrow} disabled={!canGrow} aria-label={canGrow ? 'Longer' : `Longer: ${growReason}`} className="inline-flex h-12 w-12 items-center justify-center disabled:opacity-40 lg:h-10 lg:w-10"><Plus size={16} /></button>
          </div>
          <Button size="lg" className="h-12 flex-1 lg:h-10" onClick={onContinue}>{cta}</Button>
        </div>
      </div>
    </div>
  );
}
