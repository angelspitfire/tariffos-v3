'use client';

import { Bell, BellRing, CreditCard, Database, KeyRound, SlidersHorizontal, User, Users } from 'lucide-react';

export type SettingsPageTab = 'profile' | 'security' | 'preferences' | 'team' | 'alerts' | 'notifications' | 'billing' | 'local_data';

export interface SettingsTabMeta {
  id: SettingsPageTab;
  label: string;
  description: string;
  group: 'account' | 'workspace' | 'system';
  icon: typeof User;
  ownerOnly?: boolean;
}

export const SETTINGS_TABS: readonly SettingsTabMeta[] = [
  { id: 'profile', label: 'Cuenta y Firma', description: 'Identidad aduanera, tema visual y firma digital.', group: 'account', icon: User },
  { id: 'security', label: 'Seguridad', description: 'Contraseña de acceso y estado de sesión.', group: 'account', icon: KeyRound },
  { id: 'team', label: 'Equipo', description: 'Miembros de la agencia, roles e invitaciones.', group: 'account', icon: Users, ownerOnly: true },
  { id: 'preferences', label: 'Preferencias', description: 'Legislación base, Incoterm, moneda y nivel de análisis.', group: 'workspace', icon: SlidersHorizontal },
  { id: 'alerts', label: 'Alertas normativas', description: 'Boletines oficiales y cambios de régimen legal.', group: 'workspace', icon: Bell },
  { id: 'notifications', label: 'Notificaciones', description: 'Canales push, correo y suscripciones por país.', group: 'workspace', icon: BellRing },
  { id: 'billing', label: 'Plan y Pagos', description: 'Consumo mensual y activación de plan comercial.', group: 'system', icon: CreditCard },
  { id: 'local_data', label: 'Datos locales', description: 'Respaldo JSON y caché local del navegador.', group: 'system', icon: Database },
];

const GROUP_LABELS: ReadonlyArray<{ id: SettingsTabMeta['group']; label: string }> = [
  { id: 'account', label: 'Cuenta' },
  { id: 'workspace', label: 'Espacio de trabajo' },
  { id: 'system', label: 'Sistema y plan' },
];

export interface SettingsSidebarNavProps {
  activeTab: SettingsPageTab;
  canManageTeam: boolean;
  fullName: string;
  roleLabel: string;
  jurisdictionLabel: string;
  onSelectTab: (tab: SettingsPageTab) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HA';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function SettingsSidebarNav({
  activeTab,
  canManageTeam,
  fullName,
  roleLabel,
  jurisdictionLabel,
  onSelectTab,
}: SettingsSidebarNavProps) {
  const visibleTabs = SETTINGS_TABS.filter((t) => !t.ownerOnly || canManageTeam);

  return (
    <aside className="flex shrink-0 flex-col border-b border-border-subtle bg-surface-panel/70 lg:w-64 lg:border-r lg:border-b-0">
      <div className="hidden border-b border-border-hairline p-4 lg:block">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-mono text-xs font-bold text-accent-ink">
            {getInitials(fullName)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-ink-primary">{fullName || 'Operador Aduanal'}</div>
            <div className="truncate text-[11px] text-ink-muted">{roleLabel}</div>
          </div>
        </div>
        <div className="mt-2.5 inline-flex items-center rounded-full border border-border-subtle bg-surface-muted px-2.5 py-0.5 font-mono text-[10px] font-medium text-ink-secondary">
          {jurisdictionLabel}
        </div>
      </div>

      <nav aria-label="Secciones de configuración" className="flex gap-1 overflow-x-auto p-2 lg:flex-1 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:p-3">
        {GROUP_LABELS.map((group) => {
          const items = visibleTabs.filter((t) => t.group === group.id);
          if (items.length === 0) return null;
          return (
            <div key={group.id} className="flex shrink-0 gap-1 lg:flex-col lg:gap-0.5">
              <span className="hidden px-3 pb-1 text-[10px] font-semibold tracking-wider text-ink-subtle uppercase lg:block">
                {group.label}
              </span>
              {items.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex shrink-0 cursor-pointer items-center gap-2.5 rounded-field px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
                      active ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
