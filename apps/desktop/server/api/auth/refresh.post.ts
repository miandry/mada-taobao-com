export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const refreshToken = getCookie(event, 'mada_refresh');
  // Not signed in is a normal state on the desktop site: answer without an error so the console stays clean.
  if (!refreshToken) return { success: false, data: null };
  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';
  const result = await $fetch<{ success: boolean; data: { accessToken: string; refreshToken: string; expiresIn: number } }>(
    `${config.apiBaseUrl}/auth/refresh`,
    { method: 'POST', body: { refreshToken }, headers: { 'x-locale': locale }, retry: 0, timeout: 8000 },
  );
  setCookie(event, 'mada_refresh', result.data.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 60 * 60 * 24 * 30,
  });
  return { success: result.success, data: { accessToken: result.data.accessToken, expiresIn: result.data.expiresIn } };
});
