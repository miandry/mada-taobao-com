export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  const headers = { authorization, 'x-locale': getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr' };
  const id = encodeURIComponent(String(getRouterParam(event, 'id')));
  const body = await readBody(event);
  return await $fetch(`${config.apiBaseUrl}/admin/shipping-tariffs/${id}`, { method: 'PATCH', body, headers, timeout: 8000, retry: 0 });
});
