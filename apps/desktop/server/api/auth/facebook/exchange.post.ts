// Trades the one-time code from the Facebook callback for a session.
// The refresh token goes into the same HttpOnly cookie as password login; only the access token reaches the page.
const CLIENT = 'desktop';

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody<{ code?: unknown }>(event);
  const code = typeof body?.code === 'string' ? body.code : '';
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(code)) throw createError({ statusCode: 400, statusMessage: 'Invalid code' });
  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';
  const result = await $fetch<{ success: boolean; data: { accessToken: string; refreshToken: string; expiresIn: number } }>(
    `${config.apiBaseUrl}/auth/oauth/exchange`,
    { method: 'POST', body: { code, client: CLIENT }, headers: { 'x-locale': locale }, retry: 0, timeout: 8000 },
  ).catch(() => { throw createError({ statusCode: 401, statusMessage: 'Facebook sign-in expired' }); });
  setCookie(event, 'mada_refresh', result.data.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 60 * 60 * 24 * 30,
  });
  return { success: result.success, data: { accessToken: result.data.accessToken, expiresIn: result.data.expiresIn } };
});
