const TOKEN = "chimein-admin-token";
const LOCALE = "chimein-admin-locale";

/** Storage throws when the browser blocks site data. The page then works until it is closed. */
function attempt<T>(action: () => T, fallback: T): T {
  try {
    return action();
  } catch {
    return fallback;
  }
}

export function readToken(): string | null {
  return attempt(() => sessionStorage.getItem(TOKEN) ?? localStorage.getItem(TOKEN), null);
}

/** Kept for this tab only, unless the owner asked to stay signed in. */
export function saveToken(token: string, remember: boolean): void {
  clearToken();
  attempt(() => (remember ? localStorage : sessionStorage).setItem(TOKEN, token), undefined);
}

export function clearToken(): void {
  attempt(() => {
    sessionStorage.removeItem(TOKEN);
    localStorage.removeItem(TOKEN);
  }, undefined);
}

export function readLocale(): string | null {
  return attempt(() => localStorage.getItem(LOCALE), null);
}

export function saveLocale(locale: string): void {
  attempt(() => localStorage.setItem(LOCALE, locale), undefined);
}
