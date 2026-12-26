// Asks the API to e-mail a confirmation link to the signed-in user. Failures come back as a stable code.
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization') ?? '';
  if (!authorization.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'AUTH_UNAUTHORIZED' });
  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';
  try {
    const r = await $fetch<{ data: { email: string } }>(`${config.apiBaseUrl}/auth/email-verification/request`, { method: 'POST', headers: { authorization, 'x-locale': locale }, retry: 0, timeout: 10_000 });
    return { success: true, email: r.data.email };
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    const code = typeof error?.data?.code === 'string' ? error.data.code : status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'SYSTEM_UNAVAILABLE';
    throw createError({ statusCode: status, statusMessage: code });
  }
});
