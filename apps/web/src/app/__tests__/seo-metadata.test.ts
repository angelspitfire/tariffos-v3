import { describe, expect, it } from 'vitest';
import sitemap from '../sitemap';
import robots from '../robots';
import {
  buildLandingJsonLd,
  buildLandingMetadata,
  VE_LANDING_CONFIG,
} from '@/lib/funnel/country-landings';

describe('SEO technical metadata, sitemap, robots, and JSON-LD', () => {
  it('exposes / and /ve in sitemap.xml with absolute https://haforis.com URLs', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls).toContain('https://haforis.com/');
    expect(urls).toContain('https://haforis.com/ve');
    expect(urls).toContain('https://haforis.com/privacidad');
    expect(urls).not.toContain('https://haforis.com/scanner');
  });

  it('allows public indexing and disallows /admin, /app, /api, and /activate-plan in robots.txt', () => {
    const config = robots();
    expect(config.sitemap).toBe('https://haforis.com/sitemap.xml');
    const rules = Array.isArray(config.rules) ? config.rules[0] : config.rules;
    expect(rules?.disallow).toEqual(
      expect.arrayContaining(['/admin', '/app', '/api', '/activate-plan']),
    );
  });

  it('builds OpenGraph and Twitter metadata alongside canonical/hreflang alternates for /ve', () => {
    const meta = buildLandingMetadata(VE_LANDING_CONFIG);
    expect(meta.title).toContain('Haforis');
    expect(meta.title).toContain('5.198');
    expect(meta.openGraph).toMatchObject({
      title: VE_LANDING_CONFIG.seoTitle,
      description: VE_LANDING_CONFIG.seoDescription,
      url: '/ve',
      siteName: 'Haforis',
      locale: 'es_VE',
      type: 'website',
    });
    expect(meta.twitter).toMatchObject({
      card: 'summary_large_image',
      title: VE_LANDING_CONFIG.seoTitle,
    });
  });

  it('builds SoftwareApplication and FAQPage JSON-LD graph for /ve', () => {
    const graph = buildLandingJsonLd(VE_LANDING_CONFIG);
    expect(graph['@context']).toBe('https://schema.org');
    expect(graph['@graph']).toHaveLength(2);
    expect(graph['@graph'][0]['@type']).toBe('SoftwareApplication');
    expect(graph['@graph'][0].name).toBe('Haforis');
    expect(graph['@graph'][1]['@type']).toBe('FAQPage');
    expect(graph['@graph'][1].mainEntity).toHaveLength(VE_LANDING_CONFIG.faqItems.length);
  });
});
