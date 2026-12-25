export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event);
  return $fetch(`${config.apiBaseUrl}/orders`, { headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Orders unavailable' }); });
});
