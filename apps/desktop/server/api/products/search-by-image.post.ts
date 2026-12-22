type ImageSearchBody = {
  channel?: unknown;
  image_base64?: unknown;
  image_url?: unknown;
  keyword?: unknown;
  page?: unknown;
  sort?: unknown;
  price_start?: unknown;
  price_end?: unknown;
  language?: unknown;
};

const recentCalls = new Map<string, number[]>();
const SORTS = new Set(['PRICE_ASC', 'PRICE_DESC']);

/** Public https image URL only: no credentials, no port, no IP literal or local host. HioBuy fetches it, we never do. */
function validImageUrl(value: string) {
  if (value.length > 2048) return false;
  let url: URL;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes('.') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost') || host === 'localhost') return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || host.includes(':')) return false;
  return true;
}

function price(value: unknown) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? String(amount) : undefined;
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'Product search is not configured. Set HIOBUY_API_KEY on the server.' });
  const ip = getRequestIP(event) ?? 'unknown';
  const now = Date.now();
  const calls = (recentCalls.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (calls.length >= 10 || calls.filter((time) => now - time < 10_000).length >= 3) throw createError({ statusCode: 429, statusMessage: 'Too many searches. Please wait a moment.' });
  calls.push(now);
  recentCalls.set(ip, calls);

  const length = Number(getHeader(event, 'content-length') || 0);
  if (length > 5_500_000) throw createError({ statusCode: 413, statusMessage: 'Choose an image smaller than 4 MB.' });
  const body = await readBody<ImageSearchBody>(event);
  const channel = body?.channel;
  if (channel !== '1688' && channel !== 'taobao') throw createError({ statusCode: 400, statusMessage: 'Choose 1688 or Taobao.' });

  const image_base64 = typeof body?.image_base64 === 'string' ? body.image_base64 : '';
  const image_url = typeof body?.image_url === 'string' ? body.image_url.trim() : '';
  const payload: Record<string, unknown> = { channel, language: body.language === 'fr' || body.language === 'mg' ? body.language : 'en' };
  if (image_base64) {
    if (image_base64.length > 5_400_000 || !/^[A-Za-z0-9+/=]+$/.test(image_base64)) throw createError({ statusCode: 400, statusMessage: 'Choose a valid image smaller than 4 MB.' });
    payload.image_base64 = image_base64;
  } else if (image_url) {
    if (!validImageUrl(image_url)) throw createError({ statusCode: 400, statusMessage: 'Enter a public https image URL (2048 characters maximum).' });
    payload.image_url = image_url;
  } else {
    throw createError({ statusCode: 400, statusMessage: 'Choose an image or paste an image URL.' });
  }

  const keyword = typeof body.keyword === 'string' ? body.keyword.trim() : '';
  if (keyword.length > 120) throw createError({ statusCode: 400, statusMessage: 'Keep the keyword under 120 characters.' });
  if (keyword) payload.keyword = keyword;
  payload.page = Math.max(1, Math.min(5, Number(body.page) || 1));
  payload.page_size = 20;
  if (typeof body.sort === 'string' && SORTS.has(body.sort)) payload.sort_field = body.sort;
  const priceStart = price(body.price_start);
  const priceEnd = price(body.price_end);
  if (priceStart) payload.price_start = priceStart;
  if (priceEnd) payload.price_end = priceEnd;

  try {
    return await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/search-by-image`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: payload, timeout: 30_000, retry: 0 });
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'HioBuy rejected the server API key or this marketplace is not enabled.' : status === 400 ? 'This image could not be used. Try another image.' : 'Image search is temporarily unavailable. Please try again.' });
  }
});
