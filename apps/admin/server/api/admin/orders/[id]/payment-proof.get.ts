export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  const id = encodeURIComponent(getRouterParam(event, 'id') ?? '');
  const data: ArrayBuffer = await $fetch(`${config.apiBaseUrl}/admin/orders/${id}/payment-proof`, { responseType: 'arrayBuffer', headers: { authorization }, timeout: 10000, retry: 0 }).catch((e: any) => { throw createError({ statusCode: e?.statusCode ?? 502, statusMessage: 'Proof unavailable' }); });
  const buf = Buffer.from(data);
  setHeader(event, 'content-type', buf[0] === 0x89 ? 'image/png' : buf[0] === 0x52 ? 'image/webp' : 'image/jpeg');
  setHeader(event, 'cache-control', 'private, no-store');
  return buf;
});
