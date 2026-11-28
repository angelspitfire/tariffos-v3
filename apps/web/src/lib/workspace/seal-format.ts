/**
 * Formats an ISO timestamp into dd/mm/yyyy using UTC calendar fields
 * so server and client renders stay deterministic across timezones.
 */
export function formatSealDate(iso?: string): string {
  const parsed = iso ? new Date(iso) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = String(date.getUTCFullYear());
  return `${day}/${month}/${year}`;
}
