import type { A2UIPermitItem } from '@tariffos/shared-types';

/** Parses `"RL-5 (MPPS (Salud)): Certificado..."` into structured permit fields with safe fallback. */
export function parseStructuredPermit(raw: string, fallbackName: string): A2UIPermitItem {
  const trimmed = raw.trim();
  const openIdx = trimmed.indexOf('(');
  if (openIdx > 0) {
    const code = trimmed.slice(0, openIdx).trim();
    let depth = 0;
    for (let i = openIdx; i < trimmed.length; i += 1) {
      if (trimmed[i] === '(') depth += 1;
      else if (trimmed[i] === ')') {
        depth -= 1;
        if (depth === 0) {
          const organism = trimmed.slice(openIdx + 1, i).trim();
          const rest = trimmed.slice(i + 1).replace(/^:\s*/, '').trim();
          if (code && organism && rest) {
            return { code, organism, name: rest, mandatory: true };
          }
          break;
        }
      }
    }
  }
  return { code: trimmed, organism: trimmed, name: fallbackName, mandatory: true };
}
