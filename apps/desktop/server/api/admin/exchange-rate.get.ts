export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  return await $fetch(`${config.apiBaseUrl}/admin/exchange-rates/CNY/MGA`, { headers: { authorization, 'x-locale': getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr' }, timeout: 8000, retry: 0 });
});
