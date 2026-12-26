const cache = new Map<string, string>();

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const body = await readBody<{ channel?: unknown; id?: unknown }>(event);
  const channel = body?.channel === '1688' ? '1688' : body?.channel === 'taobao' ? 'taobao' : '';
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!channel || !id || id.length > 160 || !/^[A-Za-z0-9_-]+$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'PRODUCT_ID_INVALID' });
  const key = `${channel}:${id}`;
  const hit = cache.get(key);
  if (hit) return { title: hit };
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'SEARCH_NOT_CONFIGURED' });
  try {
    const res: any = await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/detail`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: { channel, id, language: 'fr' }, timeout: 20_000, retry: 0 });
    const item = res?.product ?? res;
    const title = item?.title?.translated;
    if (typeof title === 'string' && title.trim()) {
      if (cache.size > 5000) cache.clear();
      cache.set(key, title.trim());
      return { title: title.trim() };
    }
    return { title: null };
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'UPSTREAM_UNAVAILABLE' });
  }
});
