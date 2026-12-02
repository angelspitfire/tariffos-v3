const SHORT_TIME_FORMATTER = new Intl.DateTimeFormat('es-VE', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Caracas',
});

/** Deterministic HH:MM time formatter safe for both SSR and client renders. */
export function formatShortTime(value: Date | string | undefined | null): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return SHORT_TIME_FORMATTER.format(date);
}
