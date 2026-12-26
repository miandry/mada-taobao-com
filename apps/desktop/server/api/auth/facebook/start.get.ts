// Starts Facebook sign-in through the API and sends the browser to Facebook.
// The API address stays server-side; only a Facebook URL is followed.
const CLIENT = 'desktop';

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (config.public.facebookLogin !== true) return sendRedirect(event, '/auth/facebook#error=not_configured', 302);
  try {
    const response = await $fetch.raw(`${config.apiBaseUrl}/auth/facebook/start`, {
      query: { client: CLIENT }, redirect: 'manual', retry: 0, timeout: 8000, ignoreResponseError: true,
    });
    const location = response.headers.get('location') || '';
    if (response.status === 302 && location.startsWith('https://www.facebook.com/')) return sendRedirect(event, location, 302);
    return sendRedirect(event, response.status === 503 ? '/auth/facebook#error=not_configured' : '/auth/facebook#error=failed', 302);
  } catch {
    return sendRedirect(event, '/auth/facebook#error=failed', 302);
  }
});
