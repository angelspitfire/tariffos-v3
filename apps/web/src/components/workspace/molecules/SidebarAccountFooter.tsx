'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronsUpDown } from 'lucide-react';
import type { AgencyRole, ApprovalWorkflowMode, UserProfileSettings } from '@tariffos/shared-types';
import { clearMockSession } from '@/lib/funnel/funnel-storage';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import type { WorkspacePlanStatus } from '@/lib/workspace/plan-status';
import { getInitials } from '@/lib/workspace/thread-meta';
import { AccountPopoverMenu } from './AccountPopoverMenu';

export interface SidebarAccountFooterProps {
  profile: UserProfileSettings;
  plan: WorkspacePlanStatus;
  agencyRole?: AgencyRole;
  onChangeApprovalMode: (mode: ApprovalWorkflowMode) => void;
  onOpenSettings?: () => void;
}

function resolveAccountBadge(plan: WorkspacePlanStatus): { label: string; cls: string } | null {
  if (plan.billingStatus === 'CANCELED') {
    return { label: 'De baja', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  }
  if (plan.billingStatus === 'PAST_DUE') {
    return { label: 'Pendiente', cls: 'bg-amber-500/15 text-amber-900 dark:text-amber-200' };
  }
  if (plan.isTrial || plan.isPilot) {
    return {
      label: plan.isTrial ? 'Trial' : 'Piloto',
      cls: plan.exhausted ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-accent-soft text-accent-ink',
    };
  }
  return null;
}

export function SidebarAccountFooter({
  profile, plan, agencyRole = 'OWNER', onChangeApprovalMode, onOpenSettings,
}: SidebarAccountFooterProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        setMenuOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try { clearMockSession(); if (isCloudModeEnabled()) await createSupabaseBrowserClient().auth.signOut(); } catch { /* ignore */ }
    setMenuOpen(false); setSigningOut(false); router.push('/login');
  };

  const badge = resolveAccountBadge(plan);

  return (
    <div ref={rootRef} className="relative shrink-0 border-t border-line-frost p-2">
      <button
        type="button"
        onClick={() => setMenuOpen((p) => !p)}
        aria-label="Cuenta y ajustes"
        aria-expanded={menuOpen}
        className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
          menuOpen ? 'bg-surface-hover' : 'hover:bg-surface-hover'
        }`}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-brand text-[10px] font-bold text-white">
          {getInitials(profile.fullName)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-1.5">
            <span className="truncate text-xs font-semibold text-ink-primary">{profile.fullName}</span>
            {badge ? (
              <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums ${badge.cls}`}>
                {badge.label}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-[10px] text-ink-muted">{profile.email}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden="true" />
      </button>
      {plan.nearLimit || plan.exhausted ? (
        <div
          aria-label="Alerta de cuota"
          className="mt-1 h-0.5 w-full overflow-hidden rounded-full bg-surface-subtle"
        >
          <div
            className={`h-full rounded-full ${plan.exhausted ? 'bg-rose-500' : 'bg-amber-500'}`}
            style={{ width: `${Math.min(Math.max(plan.usagePct, 6), 100)}%` }}
          />
        </div>
      ) : null}

      {menuOpen ? (
        <AccountPopoverMenu
          profile={profile}
          plan={plan}
          agencyRole={agencyRole}
          signingOut={signingOut}
          onChangeApprovalMode={onChangeApprovalMode}
          onOpenSettings={onOpenSettings}
          onCloseMenu={() => setMenuOpen(false)}
          onSignOut={() => void handleSignOut()}
        />
      ) : null}
    </div>
  );
}
