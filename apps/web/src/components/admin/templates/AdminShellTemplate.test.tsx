import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
}));

import { AdminShellTemplate } from './AdminShellTemplate';

describe('AdminShellTemplate', () => {
  it('anchors sidebar flush to the left and lets main workspace span full remaining width without centered max-width wrapper', () => {
    const { container } = render(
      <AdminShellTemplate adminEmail="admin@tariffos.app" adminRole="super_admin">
        <div>Contenido Admin</div>
      </AdminShellTemplate>
    );

    expect(screen.getByText('Consola Admin')).toBeTruthy();
    expect(screen.getByText('Contenido Admin')).toBeTruthy();

    const main = container.querySelector('main');
    expect(main).toBeTruthy();
    expect(main?.getAttribute('id')).toBe('workspace-main');
    expect(main?.className).toContain('flex-1');
    expect(main?.className).toContain('min-w-0');

    const shellBody = main?.parentElement;
    expect(shellBody).toBeTruthy();
    expect(shellBody?.className).toContain('flex-1');
    expect(shellBody?.className).toContain('w-full');
    expect(shellBody?.className).not.toContain('max-w-[1440px]');
    expect(shellBody?.className).not.toContain('mx-auto');

    const sidebar = shellBody?.querySelector('aside');
    expect(sidebar).toBeTruthy();
    expect(sidebar?.className).toContain('shrink-0');
    expect(sidebar?.className).toContain('lg:sticky');

    fireEvent.click(screen.getByRole('button', { name: /Alternar menú admin/i }));
    const mobileDialog = screen.getByRole('dialog', { name: /Menú Admin/i });
    expect(mobileDialog).toHaveAttribute('aria-modal', 'true');
  });

  it('provides #workspace-main landmark in restricted admin/layout fallback', () => {
    const adminLayoutSrc = readFileSync(
      resolve(__dirname, '../../../app/admin/layout.tsx'),
      'utf8',
    );
    expect(adminLayoutSrc).toContain('<main id="workspace-main"');
  });
});
