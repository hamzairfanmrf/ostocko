'use client';

import { Sidebar, type NavSection } from './Sidebar';
import { TopNav } from './TopNav';
import { useMobileSidebar } from '@/hooks/useMobileSidebar';

interface BaseShellProps {
  children: React.ReactNode;
  variant?: 'app' | 'admin';
  sections?: NavSection[];
  title?: string;
}

export function BaseShell({ children, variant = 'app', sections, title }: BaseShellProps) {
  const { collapsed, setCollapsed, mobileOpen, setMobileOpen } = useMobileSidebar();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        variant={variant}
        sections={sections}
        title={title}
      />
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <TopNav onMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1 overflow-y-auto flex flex-col bg-background min-h-0 min-w-0">{children}</main>
      </div>
    </div>
  );
}
