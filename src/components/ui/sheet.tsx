'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Classes for a submit bar that stays in reach at the bottom of a Sheet's scrolling body (it cancels the body's padding). */
export const SHEET_STICKY_FOOTER = 'sticky -bottom-4 -mx-4 border-t border-border bg-elevated px-4 pb-4 pt-3';

/** Bottom sheet on phones; a centred dialog on desktop (or a right-hand panel with side="right"). */
export function Sheet({
  open, onOpenChange, title, description, children, side = 'center', footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  side?: 'right' | 'center';
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 animate-fade-in bg-black/50" />
        <Dialog.Content
          className={cn(
            'fixed z-50 flex max-h-[92dvh] flex-col border-border-strong bg-elevated shadow-pop outline-none',
            'inset-x-0 bottom-0 animate-sheet-up rounded-t-lg border-t',
            side === 'right'
              ? 'md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[400px] md:rounded-none md:border-l md:border-t-0'
              : 'md:inset-auto md:left-1/2 md:top-1/2 md:w-[480px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-lg md:border',
          )}
        >
          <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border-strong md:hidden" aria-hidden />
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <Dialog.Title className="truncate text-md font-semibold">{title}</Dialog.Title>
              {description ? <Dialog.Description className="text-sm text-fg-3">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close className="-mr-2 inline-flex h-10 w-10 items-center justify-center rounded text-fg-3 hover:bg-hover hover:text-fg" aria-label="Close">
              <X size={18} strokeWidth={1.5} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
          {footer ? <div className="border-t border-border px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
