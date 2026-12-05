import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LandingPageTemplate } from '@/components/funnel/templates/LandingPageTemplate';
import {
  buildLandingMetadata,
  COUNTRY_LANDINGS_BY_SLUG,
  getCountryLandingBySlug,
} from '@/lib/funnel/country-landings';
import { loadPublicPlans } from '@/lib/funnel/public-plans';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';

export const revalidate = 300;

export function generateStaticParams() {
  return Object.keys(COUNTRY_LANDINGS_BY_SLUG).map((country) => ({ country }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ country: string }>;
}): Promise<Metadata> {
  const { country } = await params;
  const config = getCountryLandingBySlug(country);
  if (!config) {
    return {};
  }
  return buildLandingMetadata(config);
}

export default async function CountryLandingPage({
  params,
}: {
  params: Promise<{ country: string }>;
}) {
  const { country } = await params;
  const config = getCountryLandingBySlug(country);
  if (!config) {
    notFound();
  }

  const plans = await loadPublicPlans();
  const showCountrySwitcher = isCountrySwitcherEnabled();
  return (
    <LandingPageTemplate
      plans={plans}
      config={config}
      showCountrySwitcher={showCountrySwitcher}
    />
  );
}
