'use client';

import { Minus, Plus } from 'lucide-react';

export function ScoreStepper({ label, value, onChange, disabled }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const btn = 'inline-flex h-14 w-14 items-center justify-center rounded-md border border-border-strong text-fg transition-colors hover:bg-hover active:bg-hover disabled:opacity-40';
  return (
    <div className="flex items-center gap-3 rounded-md border border-border p-2">
      <span className="min-w-0 flex-1 truncate pl-1 text-md font-medium" title={label}>{label}</span>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" className={btn} onClick={() => onChange(Math.max(0, value - 1))} disabled={disabled || value <= 0} aria-label={`Decrease ${label} score`}>
          <Minus size={20} strokeWidth={1.5} aria-hidden />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          value={value}
          onChange={(e) => onChange(Math.max(0, Math.min(999, Number(e.target.value) || 0)))}
          disabled={disabled}
          aria-label={`${label} score`}
          className="h-14 w-14 rounded-md border border-border bg-transparent text-center text-2xl font-semibold tnum focus:border-accent focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button type="button" className={btn} onClick={() => onChange(Math.min(999, value + 1))} disabled={disabled} aria-label={`Increase ${label} score`}>
          <Plus size={20} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
    </div>
  );
}
