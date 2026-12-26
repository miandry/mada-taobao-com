export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody(event);
  return $fetch(`${config.apiBaseUrl}/payments`, { method: 'POST', body, headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Payments unavailable' }); });
});
