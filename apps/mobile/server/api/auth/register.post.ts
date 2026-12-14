export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody<{ email?: string; phone?: string; password: string; firstName?: string; lastName?: string; locale: 'fr' | 'mg' }>(event);
  const locale = body.locale === 'mg' ? 'mg' : 'fr';
  return await $fetch(`${config.apiBaseUrl}/auth/register`, {
    method: 'POST',
    body: { ...body, locale },
    headers: { 'x-locale': locale },
    retry: 0,
    timeout: 8000,
  });
});
