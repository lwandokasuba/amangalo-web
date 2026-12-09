import { ButtonLink } from '@/components/ui/button';
import { NotFoundAnimation } from '@/components/NotFoundAnimation';
import { AppShell } from '@/components/shell/AppShell';

export default function NotFound() {
  return (
    <AppShell>
    <div className="mx-auto max-w-sm space-y-4 pt-6 text-center">
      <NotFoundAnimation />
      <h1 className="text-lg font-semibold">We couldn’t find that page</h1>
      <p className="text-sm text-fg-2">The link may be wrong, or the competition was deleted.</p>
      <div className="flex justify-center gap-2">
        <ButtonLink href="/">Home</ButtonLink>
        <ButtonLink href="/j" variant="secondary">Enter a code</ButtonLink>
      </div>
    </div>
    </AppShell>
  );
}
