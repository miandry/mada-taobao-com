// Lists the products of one 1688 seller shop through HioBuy (/v1/products/seller/search).
// HioBuy only supports 1688 (and Weidian) shops here, not Taobao.
const hits = new Map<string, number[]>();

function rateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 15 || recent.filter((t) => now - t < 10_000).length > 5;
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'Product search is not configured.' });
  if (rateLimited(getRequestIP(event, { xForwardedFor: true }) ?? 'unknown')) throw createError({ statusCode: 429, statusMessage: 'Too many requests. Please wait a moment.' });

  const body = await readBody<{ channel?: unknown; seller_id?: unknown; keyword?: unknown; page?: unknown; sort?: unknown; language?: unknown }>(event);
  if (body?.channel !== '1688') throw createError({ statusCode: 400, statusMessage: 'Shop listings are only available for 1688 sellers.' });
  const sellerId = typeof body.seller_id === 'string' ? body.seller_id.trim() : '';
  if (!sellerId || sellerId.length > 80 || !/^[A-Za-z0-9_-]+$/.test(sellerId)) throw createError({ statusCode: 400, statusMessage: 'A valid seller ID is required.' });
  const page = Math.min(10, Math.max(1, Math.trunc(Number(body.page) || 1)));
  const language = body.language === 'fr' || body.language === 'mg' ? body.language : 'en';

  const payload: Record<string, unknown> = { channel: '1688', seller_open_id: sellerId, page, page_size: 20, language };
  const keyword = typeof body.keyword === 'string' ? body.keyword.trim().slice(0, 120) : '';
  if (keyword) payload.keyword = keyword;
  // HioBuy ignores the sort direction for 1688 shops, so the page is sorted here.
  const sort = body.sort === 'PRICE_ASC' ? 1 : body.sort === 'PRICE_DESC' ? -1 : 0;

  try {
    const result = await $fetch<{ items?: any[] }>(`${config.hioBuyApiBaseUrl}/v1/products/seller/search`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: payload, timeout: 25_000, retry: 0 });
    if (sort && Array.isArray(result?.items)) {
      const price = (item: any) => Number(item?.price?.promotion_amount ?? item?.price?.display_amount ?? item?.price?.original_amount ?? 0);
      result.items = [...result.items].sort((a, b) => (price(a) - price(b)) * sort);
    }
    return result;
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status === 401 || status === 403 ? status : status === 400 ? 400 : 502, statusMessage: status === 401 || status === 403 ? 'HioBuy rejected the server API key or this marketplace is not enabled.' : 'This shop’s products are temporarily unavailable. Please try again.' });
  }
});
