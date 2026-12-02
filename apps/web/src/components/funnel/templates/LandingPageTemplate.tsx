import { SAAS_PLANS, type SubscriptionPlanConfig } from '@tariffos/shared-types';
import {
  buildLandingJsonLd,
  GLOBAL_LANDING_CONFIG,
  type LandingEditionConfig,
} from '@/lib/funnel/country-landings';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';
import { serializeSafeJsonLd } from '@/lib/security/safe-json-ld';
import { GeoCountrySuggestionBanner } from '../molecules/GeoCountrySuggestionBanner';
import { PublicMarketingShell } from '../organisms/PublicMarketingShell';
import { LandingHero } from '../organisms/LandingHero';
import { LandingShowcaseCarousel } from '../organisms/LandingShowcaseCarousel';
import { LandingWorkflowSection } from '../organisms/LandingWorkflowSection';
import { PricingSection } from '../organisms/PricingSection';
import { LandingLeadCaptureSection } from '../organisms/LandingLeadCaptureSection';
import { LandingFaqFooter } from '../organisms/LandingFaqFooter';

export interface LandingPageTemplateProps {
  plans?: readonly SubscriptionPlanConfig[];
  config?: LandingEditionConfig;
  detectedCountryCode?: string | null;
  showCountrySwitcher?: boolean;
}

export function LandingPageTemplate({
  plans = SAAS_PLANS,
  config = GLOBAL_LANDING_CONFIG,
  detectedCountryCode,
  showCountrySwitcher,
}: LandingPageTemplateProps) {
  const showSwitcher = showCountrySwitcher ?? isCountrySwitcherEnabled();
  const jsonLd = buildLandingJsonLd(config);

  return (
    <PublicMarketingShell
      hideFooter
      activeEditionSlug={config.slug}
      showCountrySwitcher={showSwitcher}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(jsonLd) }}
      />
      {showSwitcher && config.slug === 'global' ? (
        <GeoCountrySuggestionBanner detectedCountryCode={detectedCountryCode} />
      ) : null}
      <LandingHero config={config} />
      <LandingShowcaseCarousel />
      <LandingWorkflowSection />
      <PricingSection plans={plans} />
      <LandingFaqFooter
        config={config}
        showCountrySwitcher={showSwitcher}
        beforeFooter={
          <LandingLeadCaptureSection
            defaultCountry={config.countryCode ?? 'VE'}
            landingPath={config.canonicalPath}
          />
        }
      />
    </PublicMarketingShell>
  );
}
