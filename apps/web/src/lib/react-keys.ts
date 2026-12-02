/**
 * Maps items to deterministic, collision-free React keys derived from content
 * instead of raw array indices (`no-array-index-as-key`).
 */
export function withStableKeys<T>(
  items: readonly T[],
  getBaseKey: (item: T) => string,
): Array<{ item: T; key: string }> {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = getBaseKey(item);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { item, key: count === 0 ? base : `${base}#${count}` };
  });
}
