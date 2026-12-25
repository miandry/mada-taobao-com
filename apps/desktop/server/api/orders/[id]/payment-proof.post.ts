export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  const body = await readBody(event);
  return $fetch(`${config.apiBaseUrl}/orders/${id}/payment-proof`, { method: 'POST', body, headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 15000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: e?.data?.message && typeof e.data.message === 'string' ? e.data.message : 'Orders unavailable' }); });
});
