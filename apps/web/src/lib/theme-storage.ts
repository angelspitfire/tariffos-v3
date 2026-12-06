export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'tariffos-theme-preference';
const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function resolveThemeIsDark(preference: ThemePreference, systemPrefersDark: boolean): boolean {
  if (preference === 'dark') return true;
  if (preference === 'system') return systemPrefersDark;
  return false;
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

export function subscribeSystemPrefersDark(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const mediaQuery = window.matchMedia(DARK_MEDIA_QUERY);
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', listener);
    return () => mediaQuery.removeEventListener('change', listener);
  }
  mediaQuery.addListener(listener);
  return () => mediaQuery.removeListener(listener);
}

export function readStoredThemePreference(): ThemePreference | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function subscribeStoredThemePreference(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export function writeStoredThemePreference(preference: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

export const THEME_BOOTSTRAP_SCRIPT = `(() => {
  try {
    var pref = localStorage.getItem('${THEME_STORAGE_KEY}');
    var dark = pref === 'dark' || (pref === 'system' && window.matchMedia && window.matchMedia('${DARK_MEDIA_QUERY}').matches);
    document.documentElement.classList.toggle('dark', Boolean(dark));
  } catch (e) {}
})();`;
