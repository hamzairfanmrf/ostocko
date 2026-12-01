import { BaseShell } from './BaseShell';
import { BannerStack } from './BannerStack';

interface AppShellProps {
  children: React.ReactNode;
  unreadCount?: number;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <BaseShell variant="app">
      <BannerStack />
      {children}
    </BaseShell>
  );
}
