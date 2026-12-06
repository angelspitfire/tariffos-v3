'use client';

import { useEffect, useState } from 'react';

export interface DecimalFieldProps {
  label: string;
  name: string;
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  placeholder?: string;
  className?: string;
}

interface NormalizedDecimal {
  draft: string;
  numericText: string;
}

const VALID_DECIMAL_CHARS_RE = /^[\d.,]*$/;
const MULTI_COMMA_THOUSANDS_RE = /^\d{1,3}(,\d{3})+$/;
const SINGLE_COMMA_THOUSANDS_RE = /^[1-9]\d{0,2},\d{3}$/;
const MULTI_DOT_THOUSANDS_RE = /^\d{1,3}(\.\d{3})+$/;

function stripCurrencyAndWhitespace(raw: string, allowNegative: boolean): string {
  const withoutCurrency = raw.replace(/[A-Za-z$€£¥\s\u00A0]/g, '');
  return allowNegative ? withoutCurrency : withoutCurrency.replace(/^[+-]/, '');
}

/** Normalizes typed or pasted decimal values, separating thousands grouping from decimal markers. */
function normalizeDecimalDraft(raw: string, min: number): NormalizedDecimal | null {
  if (raw.trim() === '') return { draft: '', numericText: '' };
  const cleaned = stripCurrencyAndWhitespace(raw, min < 0);
  if (cleaned === '' || !VALID_DECIMAL_CHARS_RE.test(cleaned)) return null;
  if (cleaned === '.' || cleaned === ',') {
    return { draft: cleaned, numericText: '' };
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    const stripped = cleaned.split(thousandsSep).join('');
    const parts = stripped.split(decimalSep);
    if (parts.length > 2) return null;
    return { draft: cleaned, numericText: parts.join('.') };
  }

  if (lastComma !== -1) {
    const commaCount = cleaned.split(',').length - 1;
    if (commaCount > 1) {
      if (!MULTI_COMMA_THOUSANDS_RE.test(cleaned)) return null;
      return { draft: cleaned, numericText: cleaned.replace(/,/g, '') };
    }
    if (SINGLE_COMMA_THOUSANDS_RE.test(cleaned)) {
      return { draft: cleaned, numericText: cleaned.replace(',', '') };
    }
    return { draft: cleaned, numericText: cleaned.replace(',', '.') };
  }

  if (lastDot !== -1) {
    const dotCount = cleaned.split('.').length - 1;
    if (dotCount > 1) {
      if (!MULTI_DOT_THOUSANDS_RE.test(cleaned)) return null;
      return { draft: cleaned, numericText: cleaned.replace(/\./g, '') };
    }
  }

  return { draft: cleaned, numericText: cleaned };
}

export function DecimalField({
  label,
  name,
  value,
  onChange,
  min = 0,
  placeholder = '0',
  className = '',
}: DecimalFieldProps) {
  const [draft, setDraft] = useState<string>(() => String(value));

  useEffect(() => {
    const normalized = normalizeDecimalDraft(draft, min);
    const parsed = !normalized || normalized.numericText === '' ? min : Number(normalized.numericText);
    if (parsed !== value) {
      setDraft(String(value));
    }
  }, [value, draft, min]);

  const handleChange = (raw: string) => {
    const normalized = normalizeDecimalDraft(raw, min);
    if (!normalized) return;
    setDraft(normalized.draft);
    if (normalized.numericText === '') {
      onChange(min);
      return;
    }
    const parsed = Number(normalized.numericText);
    if (Number.isFinite(parsed)) {
      onChange(Math.max(min, parsed));
    }
  };

  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="font-medium text-ink-secondary">{label}</span>
      <input
        type="text"
        name={name}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        className={`rounded-lg border border-border-subtle bg-surface-input px-3 py-2 font-mono text-sm text-ink-primary tabular-nums focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${className}`}
      />
    </label>
  );
}
