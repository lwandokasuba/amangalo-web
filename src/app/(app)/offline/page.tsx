import { WifiOff } from 'lucide-react';

export const metadata = { title: 'Offline', robots: { index: false } };

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-sm space-y-3 pt-10 text-center">
      <WifiOff size={24} strokeWidth={1.5} className="mx-auto text-fg-3" aria-hidden />
      <h1 className="text-lg font-semibold">You’re offline</h1>
      <p className="text-sm text-fg-2">Competitions you opened recently still work. Results you enter are sent when you’re back online.</p>
    </div>
  );
}
