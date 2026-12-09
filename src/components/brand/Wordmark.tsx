import { Logo } from '@/components/ui/icons';
import { cn } from '@/lib/cn';

/**
 * The Amangalo name as it appears in the header, sidebar and footer.
 * The final logo is still being chosen: swap it in here (or in `Logo`) and every placement follows.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2 font-semibold', className)}>
      <Logo />
      <span>Amangalo</span>
    </span>
  );
}
