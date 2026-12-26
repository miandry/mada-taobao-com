const allowedImageHosts = ['alicdn.com', 'taobaocdn.com', 'tbcdn.cn', 'hiobuy.com'];

export default defineEventHandler(async (event) => {
  const rawUrl = getQuery(event).url;
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) throw createError({ statusCode: 400, statusMessage: 'IMAGE_URL_INVALID' });
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw createError({ statusCode: 400, statusMessage: 'IMAGE_URL_INVALID' }); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.port || !allowedImageHosts.some((domain) => host === domain || host.endsWith(`.${domain}`))) throw createError({ statusCode: 403, statusMessage: 'IMAGE_HOST_NOT_ALLOWED' });
  try {
    const response = await fetch(url, { headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8', referer: 'https://www.1688.com/' }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw createError({ statusCode: 502, statusMessage: 'IMAGE_UNAVAILABLE' });
    const type = response.headers.get('content-type') || 'application/octet-stream';
    if (!type.startsWith('image/')) throw createError({ statusCode: 502, statusMessage: 'IMAGE_UNAVAILABLE' });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > 8_000_000) throw createError({ statusCode: 413, statusMessage: 'IMAGE_TOO_LARGE' });
    setResponseHeader(event, 'content-type', type);
    setResponseHeader(event, 'cache-control', 'public, max-age=3600, stale-while-revalidate=86400');
    setResponseHeader(event, 'x-content-type-options', 'nosniff');
    return bytes;
  } catch (error: any) {
    if (error?.statusCode) throw error;
    throw createError({ statusCode: 502, statusMessage: 'IMAGE_UNAVAILABLE' });
  }
});
