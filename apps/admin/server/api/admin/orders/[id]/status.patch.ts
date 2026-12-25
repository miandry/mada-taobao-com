export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  const body = await readBody(event);
  return await $fetch(`${config.apiBaseUrl}/admin/orders/${id}/status`, { method: 'PATCH', body, headers: { authorization, 'x-locale': getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr' }, timeout: 15000, retry: 0 });
});
