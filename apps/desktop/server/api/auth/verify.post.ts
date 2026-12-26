// Confirms an e-mail address with the token from the link (/verify-account#token=…).
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody<{ token?: unknown }>(event);
  const token = typeof body?.token === 'string' ? body.token : '';
  if (token.length < 32 || token.length > 256) throw createError({ statusCode: 400, statusMessage: 'AUTH_VERIFICATION_INVALID' });
  try {
    await $fetch(`${config.apiBaseUrl}/auth/verify`, { method: 'POST', body: { token }, retry: 0, timeout: 10_000 });
    return { success: true };
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    const code = typeof error?.data?.code === 'string' ? error.data.code : status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'SYSTEM_UNAVAILABLE';
    throw createError({ statusCode: status, statusMessage: code });
  }
});
