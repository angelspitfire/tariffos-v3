'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Building2,
  ClipboardList,
  CreditCard,
  Inbox,
  Layers,
  LayoutDashboard,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useFetchResource } from '@/lib/use-fetch-resource';

interface SidebarCounts {
  pendingPayments: number;
  pendingLeads: number;
}

const ADMIN_NAV_GROUPS = [
  {
    group: 'Operación',
    items: [
      { href: '/admin', label: 'Resumen', icon: LayoutDashboard, exact: true, badgeKey: null },
      { href: '/admin/leads', label: 'Leads', icon: Inbox, exact: false, badgeKey: 'pendingLeads' as const },
      { href: '/admin/billing', label: 'Pagos', icon: CreditCard, exact: false, badgeKey: 'pendingPayments' as const },
      { href: '/admin/onboarding', label: 'Onboarding', icon: UserPlus, exact: false, badgeKey: null },
      { href: '/admin/tenants', label: 'Tenants', icon: Building2, exact: false, badgeKey: null },
      { href: '/admin/usage', label: 'Consumo', icon: Activity, exact: false, badgeKey: null },
    ],
  },
  {
    group: 'Sistema',
    items: [
      { href: '/admin/plans', label: 'Planes', icon: Layers, exact: false, badgeKey: null },
      { href: '/admin/ai-quality', label: 'Calidad IA', icon: Sparkles, exact: false, badgeKey: null },
      { href: '/admin/ingestion', label: 'Normativa', icon: BookOpen, exact: false, badgeKey: null },
      { href: '/admin/settings', label: 'Configuración', icon: SlidersHorizontal, exact: false, badgeKey: null },
      { href: '/admin/audit', label: 'Auditoría', icon: ClipboardList, exact: false, badgeKey: null },
    ],
  },
] as const;

async function parseSidebarCounts(res: Response): Promise<SidebarCounts | null> {
  const json = (await res.json()) as { overview?: Partial<SidebarCounts> } | null;
  if (!json?.overview) return null;
  return {
    pendingPayments: json.overview.pendingPayments ?? 0,
    pendingLeads: json.overview.pendingLeads ?? 0,
  };
}

export function AdminSidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { data: counts } = useFetchResource('/api/admin/overview', parseSidebarCounts);

  return (
    <nav aria-label="Navegación administrativa" className="space-y-4">
      {ADMIN_NAV_GROUPS.map((section) => (
        <div key={section.group} className="space-y-1">
          <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-ink-subtle">
            {section.group}
          </div>
          {section.items.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            const badgeCount = item.badgeKey && counts ? counts[item.badgeKey] : 0;
            const badgeAria =
              item.badgeKey === 'pendingPayments'
                ? `${badgeCount} pagos pendientes`
                : `${badgeCount} leads pendientes`;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-accent-soft text-accent-ink border border-accent-border'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span
                    aria-label={badgeAria}
                    className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300"
                  >
                    {badgeCount}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
