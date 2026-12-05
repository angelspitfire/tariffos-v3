'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bell, BellRing, CreditCard, Database, KeyRound, Moon, SlidersHorizontal, Sun, User, Users } from 'lucide-react';
import { canConfigureApprovalPolicy, canManageAgencyTeam, type UserProfileSettings } from '@tariffos/shared-types';
import { useSelectedPlanId } from '@/lib/funnel/use-funnel-storage';
import { getSystemPrefersDark, readStoredThemePreference, resolveThemeIsDark, subscribeSystemPrefersDark, writeStoredThemePreference } from '@/lib/theme-storage';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { computePlanStatus, mergeCloudUsageIntoPlanStatus } from '@/lib/workspace/plan-status';
import { readRegulatoryPrefs, saveRegulatoryPrefs, SEED_REGULATORY_ALERTS, type NotificationChannelPrefs, type RegulatoryPrefsState } from '@/lib/workspace/regulatory-alerts';
import { useAgencyTeam } from '@/lib/workspace/use-agency-team';
import { useCloudUsageState } from '@/lib/workspace/use-cloud-usage';
import { useWorkspaceState } from '@/lib/workspace/use-workspace-state';
import { BrandWordmark } from '../atoms/BrandWordmark';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { SettingsAlertsTab } from '../molecules/SettingsAlertsTab';
import { SettingsBillingTab, SettingsLocalDataTab } from '../molecules/SettingsBillingDataTab';
import { SettingsNotificationsTab } from '../molecules/SettingsNotificationsTab';
import { SettingsPreferencesTab } from '../molecules/SettingsPreferencesTab';
import { SettingsProfileTab } from '../molecules/SettingsProfileTab';
import { SettingsSecurityTab } from '../molecules/SettingsSecurityTab';
import { SettingsTeamTab } from '../molecules/SettingsTeamTab';

export type SettingsPageTab = 'profile' | 'security' | 'preferences' | 'team' | 'alerts' | 'notifications' | 'billing' | 'local_data';

const BASE_TABS: ReadonlyArray<{ id: SettingsPageTab; label: string; icon: typeof User; ownerOnly?: boolean }> = [
  { id: 'profile', label: 'Cuenta y Firma', icon: User },
  { id: 'security', label: 'Seguridad', icon: KeyRound },
  { id: 'preferences', label: 'Preferencias', icon: SlidersHorizontal },
  { id: 'team', label: 'Equipo', icon: Users, ownerOnly: true },
  { id: 'alerts', label: 'Alertas normativas', icon: Bell },
  { id: 'notifications', label: 'Notificaciones', icon: BellRing },
  { id: 'billing', label: 'Plan y Pagos', icon: CreditCard },
  { id: 'local_data', label: 'Datos locales', icon: Database },
];

export function WorkspaceSettingsPage() {
  const router = useRouter();
  const team = useAgencyTeam();
  const agencyRole = team.currentUser?.role ?? 'OWNER';
  const ws = useWorkspaceState({ currentUser: team.currentUser });
  const planId = useSelectedPlanId('pilot');
  const { usage: cloudUsage } = useCloudUsageState();
  const plan = mergeCloudUsageIntoPlanStatus(computePlanStatus(ws.threads, planId), cloudUsage);

  const [activeTab, setActiveTab] = useState<SettingsPageTab>('profile');
  const [dirtyDraft, setDirtyDraft] = useState<UserProfileSettings | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [regPrefs, setRegPrefs] = useState<RegulatoryPrefsState>(() =>
    readRegulatoryPrefs(ws.profile.email, ws.profile.defaultJurisdictionId),
  );

  const hydratedTheme = ws.profileHydrated ? ws.profile.themePreference : (readStoredThemePreference() ?? ws.profile.themePreference);
  const draft = dirtyDraft ?? { ...ws.profile, themePreference: hydratedTheme };
  const isDirty = dirtyDraft !== null;
  const systemDark = useSyncExternalStore(subscribeSystemPrefersDark, getSystemPrefersDark, () => false);
  const isDark = resolveThemeIsDark(draft.themePreference, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const tabs = BASE_TABS.filter((t) => !t.ownerOnly || canManageAgencyTeam(agencyRole));
  const patchDraft = (patch: Partial<UserProfileSettings>) => {
    setDirtyDraft((prev) => ({ ...(prev ?? draft), ...patch }));
    setConfirmDiscard(false);
  };
  const updateRegPrefs = (updater: (prev: RegulatoryPrefsState) => RegulatoryPrefsState) => {
    const next = updater(regPrefs);
    setRegPrefs(next);
    saveRegulatoryPrefs(next);
  };
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ws.updateProfile(draft);
    writeStoredThemePreference(draft.themePreference);
    setDirtyDraft(null);
    setConfirmDiscard(false);
    ws.pushToast('Configuración guardada.', 'success');
  };
  const handleBack = () => {
    if (isDirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    router.push('/app');
  };
  const handleExportBackup = () => {
    const payload = JSON.stringify({ profile: ws.profile, threads: ws.threads, skuPrecedents: ws.skuPrecedents }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `tariffos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    ws.pushToast('Respaldo JSON descargado.', 'success');
  };

  const activeJurisdiction = JURISDICTIONS.find((j) => j.id === draft.defaultJurisdictionId) ?? JURISDICTIONS[0];
  const alerts = SEED_REGULATORY_ALERTS.map((item) => ({ ...item, read: regPrefs.readAlertIds.includes(item.id) }));

  return (
    <div className="haforis-landing flex h-dvh flex-col overflow-hidden bg-surface-app text-ink-primary">
      <WorkspaceToastBanner toast={ws.toast} />
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <header className="relative z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-surface-panel px-4">
          <div className="flex min-w-0 items-center gap-3">
            <BrandWordmark href="/app" size="sm" />
            <span className="hidden h-4 w-px bg-border-subtle sm:block" aria-hidden="true" />
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-muted px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Volver al workspace</span>
            </button>
            <h1 className="truncate text-sm font-semibold text-ink-primary">Configuración</h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => patchDraft({ themePreference: isDark ? 'light' : 'dark' })}
              aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>
            {isDirty ? (
              <button
                type="button"
                onClick={() => { setDirtyDraft(null); setConfirmDiscard(false); }}
                className="inline-flex h-8 cursor-pointer items-center rounded-full border border-border-subtle bg-surface-panel px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-hover"
              >
                Descartar
              </button>
            ) : null}
            <button
              type="submit"
              className="inline-flex h-8 cursor-pointer items-center rounded-full bg-surface-inverted px-3.5 text-xs font-semibold text-ink-on-inverted transition-colors hover:bg-surface-inverted-hover"
            >
              Guardar cambios
            </button>
          </div>
        </header>

        {confirmDiscard ? (
          <div role="alert" className="shrink-0 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-amber-900 dark:text-amber-200">Hay cambios sin guardar.</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setConfirmDiscard(false)} className="cursor-pointer rounded-full border border-border-subtle bg-surface-panel px-3 py-1 text-xs font-medium text-ink-secondary">Seguir editando</button>
                <button type="button" onClick={() => router.push('/app')} className="cursor-pointer rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700">Descartar y volver</button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <nav aria-label="Secciones de configuración" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border-subtle bg-surface-panel/70 p-2 lg:w-60 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-3">
            <span className="hidden px-3 py-1.5 text-[10px] font-semibold tracking-wider text-ink-subtle uppercase lg:block">
              Ajustes del workspace
            </span>
            {tabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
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
          </nav>

          <main id="workspace-main" className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <section className="mx-auto max-w-3xl rounded-card border border-border-subtle bg-surface-panel p-5 shadow-xs sm:p-6">
              {activeTab === 'profile' ? <SettingsProfileTab draft={draft} onChange={patchDraft} /> : null}
              {activeTab === 'security' ? <SettingsSecurityTab /> : null}
              {activeTab === 'preferences' ? (
                <SettingsPreferencesTab draft={draft} jurisdictions={JURISDICTIONS} canEditApprovalPolicy={canConfigureApprovalPolicy(agencyRole)} onChange={patchDraft} />
              ) : null}
              {activeTab === 'team' ? (
                <SettingsTeamTab
                  currentUserId={team.currentUser?.userId} members={team.members} invitations={team.invitations}
                  onInvite={team.inviteMember} onUpdateRole={team.updateMemberRole} onRevokeInvitation={team.revokeInvitation}
                />
              ) : null}
              {activeTab === 'alerts' && activeJurisdiction ? (
                <SettingsAlertsTab
                  activeJurisdiction={activeJurisdiction} jurisdictions={JURISDICTIONS} alerts={alerts}
                  subscribedJurisdictions={regPrefs.subscribedJurisdictions} onGoToNotifications={() => setActiveTab('notifications')}
                  onToggleRead={(alertId) => updateRegPrefs((prev) => ({ ...prev, readAlertIds: prev.readAlertIds.includes(alertId) ? prev.readAlertIds.filter((i) => i !== alertId) : [...prev.readAlertIds, alertId] }))}
                  onMarkAllRead={() => updateRegPrefs((prev) => ({ ...prev, readAlertIds: SEED_REGULATORY_ALERTS.map((a) => a.id) }))}
                  onRefreshAlerts={() => updateRegPrefs((prev) => ({ ...prev }))}
                />
              ) : null}
              {activeTab === 'notifications' ? (
                <SettingsNotificationsTab
                  profileEmail={draft.email} jurisdictions={JURISDICTIONS} subscribedJurisdictions={regPrefs.subscribedJurisdictions} notifications={regPrefs.notifications}
                  onUpdateNotifications={(patch: Partial<NotificationChannelPrefs>) => updateRegPrefs((prev) => ({ ...prev, notifications: { ...prev.notifications, ...patch } }))}
                  onToggleJurisdictionSub={(jurId) => updateRegPrefs((prev) => ({ ...prev, subscribedJurisdictions: { ...prev.subscribedJurisdictions, [jurId]: !prev.subscribedJurisdictions[jurId] } }))}
                />
              ) : null}
              {activeTab === 'billing' ? <SettingsBillingTab plan={plan} onClose={() => router.push('/app')} /> : null}
              {activeTab === 'local_data' ? <SettingsLocalDataTab threadsCount={ws.threads.length} skuCount={ws.skuPrecedents.length} onExportBackup={handleExportBackup} onClearLocalData={ws.clearLocalData} /> : null}
            </section>
          </main>
        </div>
      </form>
    </div>
  );
}
