type SearchBody = { channel?: unknown; keyword?: unknown; page?: unknown; page_size?: unknown; sort?: unknown; price_start?: unknown; price_end?: unknown; language?: unknown };

const SORTS = new Set(['PRICE_ASC', 'PRICE_DESC']);
function price(value: unknown) {
  const amount = Number(value);
  return value !== '' && value != null && Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? amount : undefined;
}

const recentCalls = new Map<string, number[]>();

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'SEARCH_NOT_CONFIGURED' });
  const ip = getRequestIP(event) ?? 'unknown';
  const now = Date.now();
  const calls = (recentCalls.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (calls.length >= 15 || calls.filter((time) => now - time < 10_000).length >= 4) throw createError({ statusCode: 429, statusMessage: 'RATE_LIMITED' });
  calls.push(now);
  recentCalls.set(ip, calls);
  const body = await readBody<SearchBody>(event);
  const channel = body?.channel;
  const keyword = typeof body?.keyword === 'string' ? body.keyword.trim() : '';
  if (channel !== '1688' && channel !== 'taobao') throw createError({ statusCode: 400, statusMessage: 'CHANNEL_INVALID' });
  if (keyword.length < 2 || keyword.length > 120) throw createError({ statusCode: 400, statusMessage: 'KEYWORD_LENGTH' });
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
    return await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/search`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: payload, timeout: 20_000, retry: 0 });
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'UPSTREAM_REJECTED' : 'UPSTREAM_UNAVAILABLE' });
  }
});
