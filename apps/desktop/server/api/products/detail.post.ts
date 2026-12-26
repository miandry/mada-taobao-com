export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  if (!config.hioBuyApiKey) throw createError({ statusCode: 503, statusMessage: 'SEARCH_NOT_CONFIGURED' });
  const body = await readBody<{ url?: unknown; channel?: unknown; id?: unknown; product_id?: unknown; language?: unknown }>(event);
  const url = typeof body?.url === 'string' ? body.url.trim() : '';
  const channel = body?.channel;
  const id = typeof body?.id === 'string' ? body.id.trim() : typeof body?.product_id === 'string' ? body.product_id.trim() : '';
  const payload: Record<string, string> = { language: body.language === 'fr' || body.language === 'mg' ? body.language : 'en' };
  if (url) {
    let parsed: URL;
    try { parsed = new URL(url); } catch { throw createError({ statusCode: 400, statusMessage: 'LINK_INVALID' }); }
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!['taobao.com', '1688.com', 'tmall.com'].some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) throw createError({ statusCode: 400, statusMessage: 'LINK_UNSUPPORTED' });
    const linkChannel = hostname === '1688.com' || hostname.endsWith('.1688.com') ? '1688' : 'taobao';
    // Prefer the product ID from the link: HioBuy resolves IDs more reliably than full URLs.
    const linkId = linkChannel === '1688' ? parsed.pathname.match(/\/offer\/([A-Za-z0-9_-]+)\.html/)?.[1] : parsed.searchParams.get('id') ?? undefined;
    payload.channel = linkChannel;
    if (linkId && linkId.length <= 160 && /^[A-Za-z0-9_-]+$/.test(linkId)) payload.id = linkId;
    else payload.url = url;
  } else {
    if ((channel !== '1688' && channel !== 'taobao') || !id || id.length > 160 || !/^[A-Za-z0-9_-]+$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'PRODUCT_ID_INVALID' });
    payload.channel = channel;
    payload.id = id;
  }
  try {
    return await $fetch(`${config.hioBuyApiBaseUrl}/v1/products/detail`, { method: 'POST', headers: { Authorization: `Bearer ${config.hioBuyApiKey}` }, body: payload, timeout: 20_000, retry: 0 });
  } catch (error: any) {
    const status = Number(error?.statusCode ?? error?.response?.status) || 502;
    throw createError({ statusCode: status >= 400 && status < 500 ? status : 502, statusMessage: status === 401 || status === 403 ? 'UPSTREAM_REJECTED' : 'UPSTREAM_UNAVAILABLE' });
  }
});
