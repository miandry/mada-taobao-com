export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event);
  const platform = encodeURIComponent(getRouterParam(event, 'platform') ?? '');
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  return $fetch(`${config.apiBaseUrl}/favorites/${platform}/${id}`, { method: 'DELETE', headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Favorites unavailable' }); });
});
