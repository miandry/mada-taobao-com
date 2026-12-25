export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event);
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  return $fetch(`${config.apiBaseUrl}/orders/${id}`, { headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Orders unavailable' }); });
});
