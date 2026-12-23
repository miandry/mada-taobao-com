// Desktop session: the access token lives in memory only; the refresh token is an HttpOnly cookie set by the Nuxt server routes.
export function useDesktopAuth() {
  const accessToken = useState<string>('mada-desktop-access-token', () => '');
  const checked = useState('mada-desktop-auth-checked', () => false);
  const signedIn = computed(() => Boolean(accessToken.value));

  async function restore(locale: 'fr' | 'mg' = 'fr') {
    if (!import.meta.client || checked.value || accessToken.value) return;
    checked.value = true;
    try {
      const result = await $fetch<{ data: { accessToken: string } | null }>('/api/auth/refresh', { method: 'POST', headers: { 'x-locale': locale } });
      if (result.data?.accessToken) accessToken.value = result.data.accessToken;
    } catch { /* not signed in */ }
  }

  async function login(identifier: string, password: string, locale: 'fr' | 'mg') {
    const result = await $fetch<{ data: { accessToken: string } }>('/api/auth/login', { method: 'POST', body: { identifier, password }, headers: { 'x-locale': locale } });
    accessToken.value = result.data.accessToken;
  }

  async function logout(locale: 'fr' | 'mg' = 'fr') {
    try { await $fetch('/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${accessToken.value}`, 'x-locale': locale } }); }
    finally { accessToken.value = ''; }
  }

  return { accessToken, signedIn, restore, login, logout };
}
