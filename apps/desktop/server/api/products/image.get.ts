const allowedImageHosts = ['alicdn.com', 'taobaocdn.com', 'tbcdn.cn', 'hiobuy.com'];

export default defineEventHandler(async (event) => {
  const rawUrl = getQuery(event).url;
  if (typeof rawUrl !== 'string' || rawUrl.length > 2048) throw createError({ statusCode: 400, statusMessage: 'Invalid product image URL.' });
  let url: URL;
  try { url = new URL(rawUrl); } catch { throw createError({ statusCode: 400, statusMessage: 'Invalid product image URL.' }); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.port || !allowedImageHosts.some((domain) => host === domain || host.endsWith(`.${domain}`))) throw createError({ statusCode: 403, statusMessage: 'Product image host is not allowed.' });
  try {
    const response = await fetch(url, { headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8', referer: 'https://www.1688.com/' }, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw createError({ statusCode: 502, statusMessage: 'Product image is unavailable.' });
    const type = response.headers.get('content-type') || 'application/octet-stream';
    if (!type.startsWith('image/')) throw createError({ statusCode: 502, statusMessage: 'Product image response was invalid.' });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > 8_000_000) throw createError({ statusCode: 413, statusMessage: 'Product image is too large.' });
    setResponseHeader(event, 'content-type', type);
    setResponseHeader(event, 'cache-control', 'public, max-age=3600, stale-while-revalidate=86400');
    setResponseHeader(event, 'x-content-type-options', 'nosniff');
    return bytes;
  } catch (error: any) {
    if (error?.statusCode) throw error;
    throw createError({ statusCode: 502, statusMessage: 'Product image could not be loaded.' });
  }
});
