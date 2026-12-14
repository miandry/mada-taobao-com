type SearchBody = { channel?: unknown; keyword?: unknown; page?: unknown; page_size?: unknown; language?: unknown };

const recentCalls = new Map<string, number[]>();

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) {
    throw createError({ statusCode: 503, statusMessage: 'Product search is not configured. Set HIOBUY_API_KEY on the server.' });
  }
  const ip = getRequestIP(event) ?? 'unknown';
  const now = Date.now();
  const calls = (recentCalls.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (calls.length >= 15 || calls.filter((time) => now - time < 10_000).length >= 4) {
    throw createError({ statusCode: 429, statusMessage: 'Too many searches. Please wait a moment.' });
  }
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
  try {
    return await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/search`, {
      method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` },
      body: { channel, keyword, page, page_size, language }, timeout: 20_000, retry: 0,
    });
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'HioBuy rejected the server API key or this marketplace is not enabled.' : 'HioBuy search is temporarily unavailable. Please try again.' });
  }
});
