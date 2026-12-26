// Desktop session: the access token lives in memory only; the refresh token is an HttpOnly cookie set by the Nuxt server routes.
export function useDesktopAuth() {
  const accessToken = useState<string>('mada-desktop-access-token', () => '');
  const checked = useState('mada-desktop-auth-checked', () => false);
  const signedIn = computed(() => Boolean(accessToken.value));
  const isAdmin = useState('mada-desktop-is-admin', () => false);
  if (import.meta.client) {
    watch(accessToken, async (token) => {
      if (!token) { isAdmin.value = false; return; }
      try { const r = await $fetch<{ isAdmin: boolean }>('/api/me', { headers: { authorization: `Bearer ${token}` } }); isAdmin.value = Boolean(r.isAdmin); }
      catch { isAdmin.value = false; }
    }, { immediate: true });
  }

  let inflight: Promise<void> | null = null;
  async function keepAlive() {
    if (!accessToken.value) return;
    if (inflight) return inflight;
    inflight = (async () => {
      for (let i = 0; i < 3; i++) {
        try {
          const r = await $fetch<{ data: { accessToken: string } | null }>('/api/auth/refresh', { method: 'POST' });
          if (r.data?.accessToken) accessToken.value = r.data.accessToken;
          return;
        } catch (e: unknown) {
          const st = (e as { statusCode?: number; status?: number }).statusCode ?? (e as { status?: number }).status;
          if (st === 401) { accessToken.value = ''; return; }
          await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
        }
      }
    })().finally(() => { inflight = null; });
    return inflight;
  }
  if (import.meta.client && !(window as unknown as { __madaKeepAlive?: boolean }).__madaKeepAlive) {
    (window as unknown as { __madaKeepAlive?: boolean }).__madaKeepAlive = true;
    setInterval(() => { void keepAlive(); }, 25 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void keepAlive(); });
  }

  // Several components call restore() on the same page; later callers wait for the first refresh instead of returning early.
  async function restore(locale: 'fr' | 'mg' = 'fr') {
    if (!import.meta.client || accessToken.value) return;
    const w = window as unknown as { __madaRestore?: Promise<void> };
    if (checked.value && w.__madaRestore) return w.__madaRestore;
    if (checked.value) return;
    checked.value = true;
    w.__madaRestore = (async () => {
      try {
        const result = await $fetch<{ data: { accessToken: string } | null }>('/api/auth/refresh', { method: 'POST', headers: { 'x-locale': locale } });
        if (result.data?.accessToken) accessToken.value = result.data.accessToken;
      } catch { /* not signed in */ }
    })();
    return w.__madaRestore;
  }

  async function login(identifier: string, password: string, locale: 'fr' | 'mg') {
    const result = await $fetch<{ data: { accessToken: string } }>('/api/auth/login', { method: 'POST', body: { identifier, password }, headers: { 'x-locale': locale } });
    accessToken.value = result.data.accessToken;
  }

  async function logout(locale: 'fr' | 'mg' = 'fr') {
    try { await $fetch('/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${accessToken.value}`, 'x-locale': locale } }); }
    finally { accessToken.value = ''; }
  }

  return { accessToken, signedIn, isAdmin, restore, login, logout };
}
