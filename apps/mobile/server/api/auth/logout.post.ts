export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';
  try {
    if (authorization?.startsWith('Bearer ')) {
      await $fetch(`${config.apiBaseUrl}/auth/logout`, {
        method: 'POST', headers: { authorization, 'x-locale': locale }, retry: 0, timeout: 8000,
      });
    }
  } finally {
    deleteCookie(event, 'mada_refresh', { path: '/api/auth' });
  }
  return { success: true };
});
