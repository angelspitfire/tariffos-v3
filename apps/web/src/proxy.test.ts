import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getUserMock, createServerClientMock } = vi.hoisted(() => {
  const getUser = vi.fn();
  const createServerClient = vi.fn(() => ({
    auth: { getUser },
  }));
  return { getUserMock: getUser, createServerClientMock: createServerClient };
});

vi.mock('@supabase/ssr', () => ({
  createServerClient: createServerClientMock,
}));

vi.mock('@/lib/runtime-config', () => ({
  isCloudModeEnabled: () => true,
}));

import { proxy } from './proxy';

describe('proxy middleware auth skip on public paths', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  });

  it.each(['/', '/ve', '/global', '/privacidad', '/login'])(
    'skips Supabase auth lookup for public path %s',
    async (path) => {
      const req = new NextRequest(`https://haforis.com${path}`);
      const res = await proxy(req);

      expect(createServerClientMock).not.toHaveBeenCalled();
      expect(getUserMock).not.toHaveBeenCalled();
      expect(res.status).toBe(200);
      expect(res.headers.get('location')).toBeNull();
    },
  );

  it('enforces Supabase auth lookup and redirects on protected path /app when unauthenticated', async () => {
    getUserMock.mockResolvedValue({ data: { user: null } });
    const req = new NextRequest('https://haforis.com/app');
    const res = await proxy(req);

    expect(createServerClientMock).toHaveBeenCalledTimes(1);
    expect(getUserMock).toHaveBeenCalledTimes(1);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://haforis.com/login?next=%2Fapp');
  });
});
