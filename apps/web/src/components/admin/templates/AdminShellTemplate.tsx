'use client';

import { useCallback, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Menu, ShieldCheck, X } from 'lucide-react';
import type { PlatformRole } from '@tariffos/shared-types';
import { BrandMark } from '@/components/funnel/atoms/BrandMark';
import { WorkspaceDialogShell } from '@/components/workspace/atoms/WorkspaceDialogShell';
import { useCloseOnDesktopBreakpoint } from '@/components/workspace/hooks/use-close-on-desktop-breakpoint';
import { AdminRoleBadge } from '../atoms/AdminRoleBadge';
import { AdminSidebarNav } from '../molecules/AdminSidebarNav';

export interface AdminShellTemplateProps {
  adminEmail: string | null;
  adminRole: PlatformRole;
  children: ReactNode;
}

export function AdminShellTemplate({
  adminEmail,
  adminRole,
  children,
}: AdminShellTemplateProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  useCloseOnDesktopBreakpoint(mobileOpen, closeMobile);

  return (
    <div className="min-h-screen bg-surface-app text-ink-primary flex flex-col">
      <header className="sticky top-0 z-30 h-12 border-b border-border-subtle bg-surface-panel px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            ref={menuToggleRef}
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Alternar menú admin"
            aria-expanded={mobileOpen}
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-border-subtle text-ink-secondary hover:bg-surface-hover cursor-pointer focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none lg:hidden"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <BrandMark />
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted px-2 py-0.5 rounded-md bg-surface-subtle">
            <ShieldCheck className="w-3.5 h-3.5 text-accent-ink" />
            Consola Admin
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {adminEmail && <span className="hidden md:inline text-ink-muted">{adminEmail}</span>}
          <AdminRoleBadge role={adminRole} />
          <Link
            href="/app"
            className="inline-flex min-h-9 items-center rounded-lg border border-border-strong bg-surface-panel px-3 py-1 font-semibold text-ink-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none transition-colors"
          >
            Ir al Workspace
          </Link>
        </div>
      </header>

      <div className="flex-1 flex w-full">
        <aside className="hidden lg:flex lg:flex-col w-56 shrink-0 border-r border-border-subtle bg-surface-panel/60 p-3 lg:sticky lg:top-12 lg:h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <AdminSidebarNav />
        </aside>

        <WorkspaceDialogShell
          open={mobileOpen}
          onClose={closeMobile}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuToggleRef.current?.focus();
          }}
          label="Menú Admin"
          variant="drawer"
          side="left"
          maxWidthClassName="w-64"
          overlayClassName="lg:hidden"
          contentClassName="lg:hidden p-4 space-y-4"
        >
          <div className="flex shrink-0 items-center justify-between">
            <span className="text-xs font-bold text-ink-primary">Menú Admin</span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Cerrar menú"
              className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <AdminSidebarNav onNavigate={() => setMobileOpen(false)} />
          </div>
        </WorkspaceDialogShell>

        <main id="workspace-main" className="flex-1 min-w-0 p-4 sm:p-6 lg:px-8 lg:py-6">{children}</main>
      </div>
    </div>
  );
}
