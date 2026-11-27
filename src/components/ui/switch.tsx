'use client';

import * as RadixSwitch from '@radix-ui/react-switch';
import type { ReactNode } from 'react';

export function Switch({ checked, onCheckedChange, label, hint, id }: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  id: string;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-base font-medium text-fg lg:text-sm">{label}</span>
        {hint ? <span className="block text-xs text-fg-3">{hint}</span> : null}
      </label>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="relative h-6 w-10 shrink-0 rounded-full border border-border-control bg-hover transition-colors data-[state=checked]:border-accent data-[state=checked]:bg-accent"
      >
        <RadixSwitch.Thumb className="block h-4 w-4 translate-x-1 rounded-full bg-fg transition-transform data-[state=checked]:translate-x-[18px] data-[state=checked]:bg-accent-fg" />
      </RadixSwitch.Root>
    </div>
  );
}
