import type { NextConfig } from 'next';

const DEFAULT_LOCAL_EVE_ORIGIN = 'http://127.0.0.1:2000';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR?.trim() || '.next',
  serverExternalPackages: [
    'pdfjs-dist',
    'unpdf',
    '@tariffos/database',
    '@prisma/client',
    '@prisma/adapter-pg',
    'pg',
    '@flags-sdk/vercel',
    '@vercel/flags-core',
  ],
  turbopack: {},
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      '@radix-ui/react-dialog',
      '@radix-ui/react-popover',
      '@radix-ui/react-tabs',
      '@radix-ui/react-tooltip',
      '@radix-ui/react-scroll-area',
    ],
  },
  webpack(config) {
    config.ignoreWarnings = [
      ...(config.ignoreWarnings ?? []),
      {
        module: /unpdf\/dist\/index\.mjs/,
        message: /Critical dependency: Accessing import\.meta directly is unsupported/,
      },
    ];
    return config;
  },
  async rewrites() {
    // When running `pnpm dev` + `pnpm dev:eve` without `vercel dev --local`,
    // proxy same-origin /eve/* requests to the local Eve server so browser cookies
    // and NDJSON streams work without cross-origin CORS issues.
    if (process.env.NODE_ENV !== 'development' || process.env.VERCEL === '1') {
      return [];
    }
    const eveOrigin = (process.env.EVE_BASE_URL?.trim() || DEFAULT_LOCAL_EVE_ORIGIN).replace(
      /\/+$/,
      '',
    );
    return [
      {
        source: '/eve/:path*',
        destination: `${eveOrigin}/eve/:path*`,
      },
    ];
  },
};

export default nextConfig;
