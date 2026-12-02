import { describe, expect, it } from 'vitest';
import { serializeSafeJsonLd } from './safe-json-ld';

describe('serializeSafeJsonLd', () => {
  it('escapes HTML-breaking characters (<, >, &, U+2028, U+2029) while preserving JSON.parse fidelity', () => {
    const payload = {
      '@context': 'https://schema.org',
      name: 'TariffOS & Haforis',
      description: 'Intento </script><script>window.__xss = 1</script> <!-- comentario -->',
      separators: 'line\u2028paragraph\u2029end',
    };

    const serialized = serializeSafeJsonLd(payload);

    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<');
    expect(serialized).not.toContain('>');
    expect(serialized).not.toContain('&');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(JSON.parse(serialized)).toEqual(payload);
  });
});
