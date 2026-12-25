export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody(event);
  return $fetch(`${config.apiBaseUrl}/shipping/estimate`, { method: 'POST', body, retry: 0, timeout: 8000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Shipping unavailable' }); });
});
