// Creates an account through the API. Answers with a stable code on failure so the page can show FR/MG text.
type RegisterBody = { email?: unknown; phone?: unknown; password?: unknown; firstName?: unknown; lastName?: unknown; locale?: unknown };

const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody<RegisterBody>(event);
  const locale = body?.locale === 'mg' ? 'mg' : 'fr';
  const password = typeof body?.password === 'string' ? body.password : '';
  const payload = {
    email: text(body?.email, 320),
    phone: text(body?.phone, 16),
    password,
    firstName: text(body?.firstName, 100),
    lastName: text(body?.lastName, 100),
    locale,
  };
  try {
    await $fetch(`${config.apiBaseUrl}/auth/register`, { method: 'POST', body: payload, headers: { 'x-locale': locale }, retry: 0, timeout: 10_000 });
    return { success: true };
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    const code = typeof error?.data?.code === 'string' ? error.data.code : status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'SYSTEM_UNAVAILABLE';
    throw createError({ statusCode: status >= 400 && status < 600 ? status : 502, statusMessage: code });
  }
});
