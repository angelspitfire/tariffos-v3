import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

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
  });
});
