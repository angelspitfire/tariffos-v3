'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { canConfigureApprovalPolicy, canManageAgencyTeam, type UserProfileSettings } from '@tariffos/shared-types';
import { useSelectedPlanId } from '@/lib/funnel/use-funnel-storage';
import { getSystemPrefersDark, readStoredThemePreference, resolveThemeIsDark, subscribeStoredThemePreference, subscribeSystemPrefersDark, writeStoredThemePreference } from '@/lib/theme-storage';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { computePlanStatus, mergeCloudUsageIntoPlanStatus } from '@/lib/workspace/plan-status';
import { readRegulatoryPrefs, saveRegulatoryPrefs, SEED_REGULATORY_ALERTS, type NotificationChannelPrefs, type RegulatoryPrefsState } from '@/lib/workspace/regulatory-alerts';
import { useAgencyTeam } from '@/lib/workspace/use-agency-team';
import { useCloudUsageState } from '@/lib/workspace/use-cloud-usage';
import { useWorkspaceState } from '@/lib/workspace/use-workspace-state';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { SettingsAlertsTab } from '../molecules/SettingsAlertsTab';
import { SettingsBillingTab, SettingsLocalDataTab } from '../molecules/SettingsBillingDataTab';
import { SettingsHeaderBar } from '../molecules/SettingsHeaderBar';
import { SettingsNotificationsTab } from '../molecules/SettingsNotificationsTab';
import { SettingsPreferencesTab } from '../molecules/SettingsPreferencesTab';
import { SettingsProfileTab } from '../molecules/SettingsProfileTab';
import { SettingsSecurityTab } from '../molecules/SettingsSecurityTab';
import { SETTINGS_TABS, SettingsSidebarNav, type SettingsPageTab } from '../molecules/SettingsSidebarNav';
import { SettingsTeamTab } from '../molecules/SettingsTeamTab';

export type { SettingsPageTab };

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
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [regPrefs, setRegPrefs] = useState<RegulatoryPrefsState>(() =>
    readRegulatoryPrefs(ws.profile.email, ws.profile.defaultJurisdictionId),
  );

  const storedThemePref = useSyncExternalStore(subscribeStoredThemePreference, readStoredThemePreference, () => null);
  const hydratedTheme = ws.profileHydrated ? ws.profile.themePreference : (storedThemePref ?? ws.profile.themePreference);
  const draft = dirtyDraft ?? { ...ws.profile, themePreference: hydratedTheme };
  const isDirty = dirtyDraft !== null;
  const systemDark = useSyncExternalStore(subscribeSystemPrefersDark, getSystemPrefersDark, () => false);
  const isDark = resolveThemeIsDark(draft.themePreference, systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const patchDraft = (patch: Partial<UserProfileSettings>) => {
    setDirtyDraft((prev) => ({ ...(prev ?? draft), ...patch }));
    setConfirmDiscard(false);
  };
  const updateRegPrefs = (updater: (prev: RegulatoryPrefsState) => RegulatoryPrefsState) => {
    const next = updater(regPrefs);
    setRegPrefs(next);
    saveRegulatoryPrefs(next);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      writeStoredThemePreference(draft.themePreference);
      await ws.updateProfile(draft);
      setDirtyDraft(null);
      setConfirmDiscard(false);
      ws.pushToast('Configuración guardada.', 'success');
    } finally {
      setSaving(false);
    }
  };
  const handleQuickToggleTheme = () => {
    const nextPref = isDark ? 'light' : 'dark';
    writeStoredThemePreference(nextPref);
    if (dirtyDraft) setDirtyDraft({ ...dirtyDraft, themePreference: nextPref });
    void ws.updateProfile({ themePreference: nextPref });
  };
  const threadParam = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('thread'),
    () => null,
  );
  const returnHref = threadParam ? `/app?thread=${encodeURIComponent(threadParam)}` : '/app';
  const showSaveButton = activeTab === 'profile' || activeTab === 'preferences' || isDirty;

  const handleBack = () => {
    if (isDirty && !confirmDiscard) { setConfirmDiscard(true); return; }
    router.push(returnHref);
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
  const activeMeta = SETTINGS_TABS.find((t) => t.id === activeTab) ?? SETTINGS_TABS[0]!;
  const ActiveIcon = activeMeta.icon;
  const alerts = SEED_REGULATORY_ALERTS.map((item) => ({ ...item, read: regPrefs.readAlertIds.includes(item.id) }));

  return (
    <div className="haforis-landing flex h-dvh flex-col overflow-hidden bg-surface-app text-ink-primary">
      <WorkspaceToastBanner toast={ws.toast} />
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <SettingsHeaderBar
          isDark={isDark}
          isDirty={isDirty}
          saving={saving}
          showSaveButton={showSaveButton}
          returnHref={returnHref}
          confirmDiscard={confirmDiscard}
          onBack={handleBack}
          onQuickToggleTheme={handleQuickToggleTheme}
          onDiscard={() => { setDirtyDraft(null); setConfirmDiscard(false); }}
          onCancelDiscard={() => setConfirmDiscard(false)}
          onConfirmDiscardAndLeave={() => router.push(returnHref)}
        />

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <SettingsSidebarNav
            activeTab={activeTab}
            canManageTeam={canManageAgencyTeam(agencyRole)}
            fullName={draft.fullName}
            roleLabel={draft.role}
            jurisdictionLabel={`${activeJurisdiction?.country ?? 'VE'} · ${activeJurisdiction?.authority ?? 'SENIAT'}`}
            onSelectTab={setActiveTab}
          />

          <main id="workspace-main" className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="flex items-start gap-3 px-1">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-accent-soft text-accent-ink">
                  <ActiveIcon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-ink-primary">{activeMeta.label}</h2>
                  <p className="text-xs text-ink-muted">{activeMeta.description}</p>
                </div>
              </div>

              <section className="rounded-card border border-border-subtle bg-surface-panel p-5 shadow-xs sm:p-6">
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
                {activeTab === 'billing' ? <SettingsBillingTab plan={plan} onClose={() => router.push(returnHref)} /> : null}
                {activeTab === 'local_data' ? <SettingsLocalDataTab threadsCount={ws.threads.length} skuCount={ws.skuPrecedents.length} onExportBackup={handleExportBackup} onClearLocalData={ws.clearLocalData} /> : null}
              </section>
            </div>
          </main>
        </div>
      </form>
    </div>
  );
}
