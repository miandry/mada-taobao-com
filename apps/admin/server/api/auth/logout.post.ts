export default defineEventHandler(async (event) => {
  assertAdminOrigin(event);
  const config = useRuntimeConfig(event);
  const refreshToken = getCookie(event, 'mada_refresh');
  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';

  try {
    if (refreshToken) {
      await $fetch(`${config.apiBaseUrl}/auth/logout-refresh`, {
        method: 'POST',
        body: { refreshToken },
        headers: { 'x-locale': locale },
        retry: 0,
        timeout: 8000,
      });
    }
  } finally {
    deleteCookie(event, 'mada_refresh', { path: '/api/auth' });
  }

  return { success: true };
});
