import { redirect } from 'next/navigation';
import { WorkspaceSettingsPage } from '@/components/workspace/organisms/WorkspaceSettingsPage';
import { resolveCloudFunnelGateRedirect } from '@/lib/funnel/server-account-gate';

export const dynamic = 'force-dynamic';

export default async function WorkspaceSettingsRoutePage() {
  const redirectTarget = await resolveCloudFunnelGateRedirect({
    route: 'app',
    hasFunnelPlanParam: false,
  });
  if (redirectTarget) {
    redirect(redirectTarget);
  }
  return <WorkspaceSettingsPage />;
}
