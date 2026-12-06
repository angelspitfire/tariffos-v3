'use client';

import { useEffect, useRef, useState } from 'react';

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

const UNSIGNED_DECIMAL_CHARS_RE = /^[\d.,]*$/;
const SIGNED_DECIMAL_CHARS_RE = /^-?[\d.,]*$/;
const CURRENCY_PREFIX_RE = /^(?:USD|EUR|GBP|VES|COP|BRL|MXN|Bs\.?|[$€£¥])\s*/i;
const CURRENCY_SUFFIX_RE = /\s*(?:USD|EUR|GBP|VES|COP|BRL|MXN|Bs\.?|[$€£¥])$/i;
const MULTI_COMMA_THOUSANDS_RE = /^-?\d{1,3}(,\d{3})+$/;
const SINGLE_COMMA_THOUSANDS_RE = /^-?[1-9]\d{0,2},\d{3}$/;
const MULTI_DOT_THOUSANDS_RE = /^-?\d{1,3}(\.\d{3})+$/;
const INCREMENTAL_COMMA_DECIMAL_RE = /^-?\d+,\d{1,2}$/;

function stripCurrencyAndWhitespace(raw: string): string {
  return raw
    .trim()
    .replace(CURRENCY_PREFIX_RE, '')
    .replace(CURRENCY_SUFFIX_RE, '')
    .replace(/[\s\u00A0]/g, '');
}

/** Normalizes typed or pasted decimal values, separating thousands grouping from decimal markers. */
function normalizeDecimalDraft(
  raw: string,
  min: number,
  prevDraft = '',
  forceSingleCommaDecimal = false,
): NormalizedDecimal | null {
  if (raw.trim() === '') return { draft: '', numericText: '' };
  const cleaned = stripCurrencyAndWhitespace(raw);
  const charsRe = min < 0 ? SIGNED_DECIMAL_CHARS_RE : UNSIGNED_DECIMAL_CHARS_RE;
  if (cleaned === '' || !charsRe.test(cleaned)) return null;
  if (cleaned === '-' || cleaned === '.' || cleaned === ',' || cleaned === '-.' || cleaned === '-,') {
    return { draft: cleaned, numericText: '' };
  }

  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  if (lastDot !== -1 && lastComma !== -1) {
    const lastSepIndex = Math.max(lastDot, lastComma);
    const decimalSep = lastDot > lastComma ? '.' : ',';
    const thousandsSep = decimalSep === '.' ? ',' : '.';
    const intPart = cleaned.slice(0, lastSepIndex);
    const fracPart = cleaned.slice(lastSepIndex + 1);
    const intGroupingRe = thousandsSep === ',' ? MULTI_COMMA_THOUSANDS_RE : MULTI_DOT_THOUSANDS_RE;
    if (!intGroupingRe.test(intPart) || !/^\d*$/.test(fracPart)) return null;
    return {
      draft: cleaned,
      numericText: `${intPart.split(thousandsSep).join('')}.${fracPart}`,
    };
  }

  if (lastComma !== -1) {
    const commaCount = cleaned.split(',').length - 1;
    if (commaCount > 1) {
      if (!MULTI_COMMA_THOUSANDS_RE.test(cleaned)) return null;
      return { draft: cleaned, numericText: cleaned.replace(/,/g, '') };
    }
    const isIncrementalDecimal =
      forceSingleCommaDecimal ||
      (INCREMENTAL_COMMA_DECIMAL_RE.test(prevDraft) && cleaned.startsWith(prevDraft));
    if (!isIncrementalDecimal && SINGLE_COMMA_THOUSANDS_RE.test(cleaned)) {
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
  const commaDecimalActiveRef = useRef(false);

  useEffect(() => {
    const normalized = normalizeDecimalDraft(draft, min, '', commaDecimalActiveRef.current);
    const parsed = !normalized || normalized.numericText === '' ? min : Number(normalized.numericText);
    if (parsed !== value) {
      commaDecimalActiveRef.current = false;
      setDraft(String(value));
    }
  }, [value, draft, min]);

  const handleChange = (raw: string) => {
    const normalized = normalizeDecimalDraft(raw, min, draft);
    if (!normalized) return;
    commaDecimalActiveRef.current =
      normalized.draft.includes(',') &&
      !normalized.draft.includes('.') &&
      normalized.numericText.includes('.');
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
        className={`rounded-lg border border-border-subtle bg-surface-input px-3 py-2 font-mono text-base sm:text-sm text-ink-primary tabular-nums focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${className}`}
      />
    </label>
  );
}
