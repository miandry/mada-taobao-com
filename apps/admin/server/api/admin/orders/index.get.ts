export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  const status = getQuery(event).status === 'all' ? 'all' : 'pending';
  return await $fetch(`${config.apiBaseUrl}/admin/orders?status=${status}`, { headers: { authorization, 'x-locale': getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr' }, timeout: 15000, retry: 0 });
});
