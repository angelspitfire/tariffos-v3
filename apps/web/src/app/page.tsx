import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LandingPageTemplate } from '@/components/funnel/templates/LandingPageTemplate';
import {
  buildLandingMetadata,
  getCountryLandingBySlug,
  resolveRootLandingConfig,
} from '@/lib/funnel/country-landings';
import { loadPublicPlans } from '@/lib/funnel/public-plans';
import {
  getDefaultLandingCountry,
  isCountrySwitcherEnabled,
} from '@/lib/runtime-config';

export const revalidate = 300;

export function generateMetadata(): Metadata {
  const defaultCountry = getDefaultLandingCountry();
  const config = resolveRootLandingConfig(defaultCountry);
  return buildLandingMetadata(config);
}

export default async function HomePage() {
  const defaultCountry = getDefaultLandingCountry();
  const pinnedCountry =
    defaultCountry !== 'global' ? getCountryLandingBySlug(defaultCountry) : null;
  if (pinnedCountry) {
    redirect(pinnedCountry.canonicalPath);
  }

  const plans = await loadPublicPlans();
  const config = resolveRootLandingConfig(defaultCountry);
  const showCountrySwitcher = isCountrySwitcherEnabled();

  return (
    <LandingPageTemplate
      plans={plans}
      config={config}
      showCountrySwitcher={showCountrySwitcher}
    />
  );
}
