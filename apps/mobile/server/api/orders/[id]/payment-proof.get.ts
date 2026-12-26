export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  const data: ArrayBuffer = await $fetch(`${config.apiBaseUrl}/orders/${id}/payment-proof`, { responseType: 'arrayBuffer', headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 10000 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Proof unavailable' }); });
  const buf = Buffer.from(data);
  const png = buf[0] === 0x89 && buf[1] === 0x50;
  const webp = buf[0] === 0x52 && buf[1] === 0x49;
  setHeader(event, 'content-type', png ? 'image/png' : webp ? 'image/webp' : 'image/jpeg');
  setHeader(event, 'cache-control', 'private, no-store');
  return buf;
});
