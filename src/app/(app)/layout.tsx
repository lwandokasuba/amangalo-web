import { AppShell } from '@/components/shell/AppShell';

export default function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  return (
    <AppShell>
      {children}
      {modal}
    </AppShell>
  );
}
