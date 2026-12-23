// Starts Google sign-in through the API and sends the browser to Google.
// The API address stays server-side; only a Google URL is followed.
const CLIENT = 'desktop';

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  try {
    const response = await $fetch.raw(`${config.apiBaseUrl}/auth/google/start`, {
      query: { client: CLIENT }, redirect: 'manual', retry: 0, timeout: 8000, ignoreResponseError: true,
    });
    const location = response.headers.get('location') || '';
    if (response.status === 302 && location.startsWith('https://accounts.google.com/')) return sendRedirect(event, location, 302);
    return sendRedirect(event, response.status === 503 ? '/auth/google#error=not_configured' : '/auth/google#error=failed', 302);
  } catch {
    return sendRedirect(event, '/auth/google#error=failed', 302);
  }
});
