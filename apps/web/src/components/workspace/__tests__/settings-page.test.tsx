import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { WorkspaceSettingsPage } from '../organisms/WorkspaceSettingsPage';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  updateProfile: vi.fn(),
  pushToast: vi.fn(),
  clearLocalData: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('@/lib/workspace/use-workspace-state', () => ({
  useWorkspaceState: () => ({
    profile: DEFAULT_USER_PROFILE,
    profileHydrated: true,
    threads: [{ id: 't-1', messages: [] }],
    skuPrecedents: [],
    toast: null,
    updateProfile: mocks.updateProfile,
    pushToast: mocks.pushToast,
    clearLocalData: mocks.clearLocalData,
  }),
}));

vi.mock('@/lib/workspace/use-agency-team', () => ({
  useAgencyTeam: () => ({
    currentUser: { userId: 'u-1', role: 'OWNER', fullName: 'Ana', email: 'ana@tariffos.ve' },
    members: [],
    invitations: [],
    inviteMember: vi.fn(),
    updateMemberRole: vi.fn(),
    revokeInvitation: vi.fn(),
  }),
}));

vi.mock('@/lib/funnel/use-funnel-storage', () => ({
  useSelectedPlanId: () => 'trial',
}));

vi.mock('@/lib/workspace/use-cloud-usage', () => ({
  useCloudUsageState: () => ({ usage: null, loaded: true }),
}));

describe('WorkspaceSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.classList.remove('dark');
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
    cleanup();
  });

  it('navigates sections, previews and saves themePreference on full page', async () => {
    const user = userEvent.setup();
    render(<WorkspaceSettingsPage />);

    expect(screen.getByRole('heading', { name: /Configuración/i })).toBeInTheDocument();
    expect(screen.getByText(/Identidad del operador aduanero/i)).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Oscuro/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: /Preferencias/i }));
    expect(screen.getByText(/Parámetros predeterminados de análisis/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar cambios/i }));
    expect(mocks.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ themePreference: 'dark' }));
    expect(mocks.pushToast).toHaveBeenCalledWith('Configuración guardada.', 'success');
  });

  it('guards unsaved changes when returning to workspace', async () => {
    const user = userEvent.setup();
    render(<WorkspaceSettingsPage />);

    const nameInput = screen.getByLabelText(/Nombre completo/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'María Pérez');

    await user.click(screen.getByRole('button', { name: /Volver al workspace/i }));
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByText(/Hay cambios sin guardar/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Descartar y volver/i }));
    expect(mocks.push).toHaveBeenCalledWith('/app');
  });

  it('hides header Guardar cambios button on standalone tabs (Seguridad) when clean and preserves ?thread= on return', async () => {
    window.history.replaceState({}, '', '/app/settings?thread=thread-abc');
    const user = userEvent.setup();
    render(<WorkspaceSettingsPage />);

    expect(screen.getByRole('button', { name: /Guardar cambios/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Seguridad/i }));
    expect(screen.queryByRole('button', { name: /Guardar cambios/i })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Cuenta y Firma/i }));
    expect(screen.getByRole('button', { name: /Guardar cambios/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Volver al workspace/i }));
    expect(mocks.push).toHaveBeenCalledWith('/app?thread=thread-abc');
  });
});
