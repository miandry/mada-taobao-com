type SearchBody = { channel?: unknown; keyword?: unknown; page?: unknown; page_size?: unknown; sort?: unknown; price_start?: unknown; price_end?: unknown; language?: unknown };

const SORTS = new Set(['PRICE_ASC', 'PRICE_DESC']);
function price(value: unknown) {
  const amount = Number(value);
  return value !== '' && value != null && Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? amount : undefined;
}

const CAPTURE_LIMIT = 5;
const recentCalls = new Map<string, number[]>();

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'Product search is not configured. Set HIOBUY_API_KEY on the server.' });
  const ip = getRequestIP(event) ?? 'unknown';
  const now = Date.now();
  const calls = (recentCalls.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (calls.length >= 15 || calls.filter((time) => now - time < 10_000).length >= 4) throw createError({ statusCode: 429, statusMessage: 'Too many searches. Please wait a moment.' });
  calls.push(now);
  recentCalls.set(ip, calls);
  const body = await readBody<SearchBody>(event);
  const channel = body?.channel;
  const keyword = typeof body?.keyword === 'string' ? body.keyword.trim() : '';
  if (channel !== '1688' && channel !== 'taobao') throw createError({ statusCode: 400, statusMessage: 'Choose 1688 or Taobao.' });
  if (keyword.length < 2 || keyword.length > 120) throw createError({ statusCode: 400, statusMessage: 'Enter a search from 2 to 120 characters.' });
  const page = Math.max(1, Math.min(5, Number(body.page) || 1));
  const page_size = Math.max(1, Math.min(channel === '1688' ? 50 : 20, Number(body.page_size) || 20));
  const language = body.language === 'fr' || body.language === 'mg' ? body.language : 'en';
  const payload: Record<string, unknown> = { channel, keyword, page, page_size, language };
  if (typeof body.sort === 'string' && SORTS.has(body.sort)) payload.sort = body.sort;
  const priceStart = price(body.price_start);
  const priceEnd = price(body.price_end);
  if (priceStart !== undefined) payload.price_start = priceStart;
  if (priceEnd !== undefined) payload.price_end = priceEnd;
  try {
    const result: any = await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/search`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: payload, timeout: 20_000, retry: 0 });
    if (page === 1) captureSearch(config, channel, keyword, result);
    return result;
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'HioBuy rejected the server API key or this marketplace is not enabled.' : 'HioBuy search is temporarily unavailable. Please try again.' });
  }
});

function captureSearch(config: any, channel: string, keyword: string, result: any) {
  if (!config.captureSecret) return;
  try {
    const list = result?.items ?? result?.data?.items ?? [];
    if (!Array.isArray(list)) return;
    const norm = (v: any) => (typeof v === 'string' && v ? (v.startsWith('//') ? `https:${v}` : v.startsWith('http://') ? `https://${v.slice(7)}` : v) : '');
    const items = list.slice(0, CAPTURE_LIMIT).map((item: any) => {
      const title = item.title?.original || item.title?.translated || (typeof item.title === 'string' ? item.title : '');
      const amount = item.price?.promotion_amount ?? item.price?.display_amount ?? item.price?.original_amount ?? item.price?.amount ?? 0;
      const imgs = [item.image, item.image_url, ...(Array.isArray(item.images) ? item.images.map((i: any) => typeof i === 'string' ? i : i?.url) : [])].map(norm).filter(Boolean);
      return { externalProductId: String(item.source_product_id || item.id || item.product_id || ''), title, priceCny: Number(amount) || 0, imageUrls: [...new Set(imgs)].slice(0, 8), sourceUrl: item.source_url || '' };
    }).filter((i: any) => i.externalProductId && i.title && i.sourceUrl && i.imageUrls.length);
    if (!items.length) return;
    void $fetch(`${config.apiBaseUrl}/search-captures`, { method: 'POST', headers: { 'x-capture-secret': config.captureSecret }, body: { keyword, platform: channel === '1688' ? 'ALIBABA_1688' : 'TAOBAO', items }, timeout: 5000, retry: 0 }).catch(() => {});
  } catch { /* never break search */ }
}
