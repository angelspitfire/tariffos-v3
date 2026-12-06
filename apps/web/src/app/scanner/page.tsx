import type { Metadata } from 'next';
import { PublicMarketingShell } from '@/components/funnel/organisms/PublicMarketingShell';
import { PublicScannerClient } from '@/components/scanner/organisms/PublicScannerClient';
import { isCountrySwitcherEnabled } from '@/lib/runtime-config';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Escáner Público de Arancel y Catálogo Shopify | Haforis',
  description:
    'Audita archivos CSV, XLSX y exportaciones de Shopify 100% en tu navegador (0 bytes subidos). Detecta códigos HS faltantes, formatos inválidos, origen y valoración CIF determinista.',
  alternates: {
    canonical: '/scanner',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function ScannerPage() {
  return (
    <PublicMarketingShell
      activeEditionSlug="ve"
      sectionBasePath="/"
      showCountrySwitcher={isCountrySwitcherEnabled()}
    >
      <PublicScannerClient />
    </PublicMarketingShell>
  );
}
