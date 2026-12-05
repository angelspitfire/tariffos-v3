import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import type { Metadata, Viewport } from 'next';
import { DM_Sans, Inter, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { InlineScript } from '@/components/shared/InlineScript';
import { MotionProvider } from '@/components/shared/MotionProvider';
import { THEME_BOOTSTRAP_SCRIPT } from '@/lib/theme-storage';

import './globals.css';

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-dm-sans',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-jetbrains',
});

const FALLBACK_SITE_URL = 'https://tariffos.app';
const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
const metadataBase = new URL(
  configuredSiteUrl && URL.canParse(configuredSiteUrl) ? configuredSiteUrl : FALLBACK_SITE_URL,
);

export const metadata: Metadata = {
  metadataBase,
  title: 'Haforis · Clasificación Arancelaria Inteligente',
  description: 'Estación de trabajo aduanero y clasificación arancelaria asistida por IA',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e6eaf0' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1020' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const isVercelRuntime = process.env.VERCEL === '1';

  return (
    <html lang="es" suppressHydrationWarning className={`${dmSans.variable} ${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <InlineScript html={THEME_BOOTSTRAP_SCRIPT} />
      </head>
      <body className="bg-surface-app font-sans text-ink-primary antialiased">
        <a
          href="#workspace-main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-field focus:bg-surface-panel focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-ink-primary focus:shadow-elev-2 focus:ring-2 focus:ring-accent-brand focus:outline-none"
        >
          Saltar al contenido principal
        </a>
        <MotionProvider>{children}</MotionProvider>
        {isVercelRuntime ? (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        ) : null}
      </body>
    </html>
  );
}
