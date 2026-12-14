export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'Product search is not configured. Set HIOBUY_API_KEY on the server.' });
  const length = Number(getHeader(event, 'content-length') || 0);
  if (length > 5_500_000) throw createError({ statusCode: 413, statusMessage: 'Choose an image smaller than 4 MB.' });
  const body = await readBody<{ channel?: unknown; image_base64?: unknown; image_url?: unknown; language?: unknown }>(event);
  const channel = body?.channel;
  const image_base64 = typeof body?.image_base64 === 'string' ? body.image_base64 : '';
  if (channel !== '1688' && channel !== 'taobao') throw createError({ statusCode: 400, statusMessage: 'Choose 1688 or Taobao.' });
  if (!image_base64 || image_base64.length > 5_400_000 || !/^[A-Za-z0-9+/=]+$/.test(image_base64)) throw createError({ statusCode: 400, statusMessage: 'Choose a valid image smaller than 4 MB.' });
  try {
    return await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/search-by-image`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: { channel, image_base64, language: body.language === 'fr' || body.language === 'mg' ? body.language : 'en' }, timeout: 30_000, retry: 0 });
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'HioBuy rejected the server API key or this marketplace is not enabled.' : 'Image search is temporarily unavailable. Please try again.' });
  }
});
