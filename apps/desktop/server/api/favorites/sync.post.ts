export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody(event);
  return $fetch(`${config.apiBaseUrl}/favorites/sync`, { method: 'POST', body, headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 15000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Favorites unavailable' }); });
});
