import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn, unless } from '@/lib/cn';

const control = 'w-full rounded border border-border-control bg-transparent px-3 text-fg placeholder:text-fg-3 transition-colors hover:border-fg-3 focus:border-accent focus:outline-none focus-visible:outline-none focus:shadow-glow disabled:opacity-50';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(control, 'h-12 lg:h-10', unless(className, ['text-lg', 'text-xl', 'text-sm'], 'text-md'), className)} {...props} />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn(control, 'py-3 text-md leading-6', unless(className, ['min-h-'], 'min-h-[120px]'), className)} {...props} />
));
Textarea.displayName = 'Textarea';

export function Field({ label, hint, error, htmlFor, children, className }: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-fg">{label}</label>
      {children}
      {error ? (
        <p className="text-xs text-live" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-xs text-fg-3">{hint}</p>
      ) : null}
    </div>
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, 'h-12 appearance-none pr-8 text-md lg:h-10', className)} {...props}>
      {children}
    </select>
  );
}
