import { describe, expect, it } from 'vitest';
import * as CountryPageModule from '@/app/[country]/page';
import * as HomePageModule from '@/app/page';
import * as PrivacyPageModule from '@/app/privacidad/page';

describe('public landing routes static/ISR configuration', () => {
  it('configures ISR revalidate on HomePage without force-dynamic', () => {
    expect((HomePageModule as Record<string, unknown>).dynamic).not.toBe('force-dynamic');
    expect((HomePageModule as Record<string, unknown>).revalidate).toBeTypeOf('number');
  });

  it('configures ISR revalidate on CountryLandingPage without force-dynamic', () => {
    expect((CountryPageModule as Record<string, unknown>).dynamic).not.toBe('force-dynamic');
    expect((CountryPageModule as Record<string, unknown>).revalidate).toBeTypeOf('number');
  });

  it('configures ISR revalidate on PrivacySecurityPage without force-dynamic', () => {
    expect((PrivacyPageModule as Record<string, unknown>).dynamic).not.toBe('force-dynamic');
    expect((PrivacyPageModule as Record<string, unknown>).revalidate).toBeTypeOf('number');
  });
});
