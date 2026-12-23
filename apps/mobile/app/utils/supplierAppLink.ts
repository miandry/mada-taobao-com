// Links that open a supplier product in the Taobao or 1688 app when it is installed,
// and in the supplier's website otherwise.
//
// - Android: Chrome intent URL with `package` and `S.browser_fallback_url`
//   (https://developer.chrome.com/docs/android/intents). If the app is missing,
//   Chrome opens the fallback website instead.
// - iOS: the plain https product URL. iOS hands it to the app through universal
//   links when the app is installed; no custom scheme, so no "invalid address" dialog.
// - Elsewhere: the https product URL in a new tab.
//
// Only a product ID taken from an allowed supplier host is ever used; the link is
// rebuilt from that ID, so no arbitrary URL can reach the intent.

export type SupplierApp = 'taobao' | '1688';
export type SupplierLink = { app: SupplierApp; webUrl: string; href: string; opensApp: boolean };

const ANDROID_PACKAGES: Record<SupplierApp, string> = {
  taobao: 'com.taobao.taobao', // Taobao (also opens Tmall items)
  '1688': 'com.alibaba.wireless', // 1688
};

function hostMatches(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Canonical https product page rebuilt from a validated product ID. */
export function supplierProduct(sourceUrl: string | undefined | null): { app: SupplierApp; webUrl: string } | null {
  if (!sourceUrl) return null;
  let url: URL;
  try { url = new URL(sourceUrl.startsWith('//') ? `https:${sourceUrl}` : sourceUrl); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();

  if (hostMatches(host, '1688.com')) {
    const id = url.pathname.match(/\/offer\/(\d{1,20})\.html$/)?.[1];
    return id ? { app: '1688', webUrl: `https://detail.1688.com/offer/${id}.html` } : null;
  }
  if (hostMatches(host, 'taobao.com') || hostMatches(host, 'tmall.com')) {
    const id = url.searchParams.get('id') ?? '';
    // Numeric IDs and the opaque IDs returned by the product API.
    return /^[A-Za-z0-9_-]{1,160}$/.test(id) ? { app: 'taobao', webUrl: `https://item.taobao.com/item.htm?id=${encodeURIComponent(id)}` } : null;
  }
  return null;
}

export function detectMobileOs(userAgent: string): 'android' | 'ios' | 'other' {
  if (/android/i.test(userAgent)) return 'android';
  if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && /mobile/i.test(userAgent))) return 'ios';
  return 'other';
}

export function supplierAppLink(sourceUrl: string | undefined | null, userAgent = ''): SupplierLink | null {
  const product = supplierProduct(sourceUrl);
  if (!product) return null;
  const os = detectMobileOs(userAgent);
  if (os === 'android') {
    const withoutScheme = product.webUrl.replace(/^https:\/\//, '');
    const href = `intent://${withoutScheme}#Intent;scheme=https;package=${ANDROID_PACKAGES[product.app]};S.browser_fallback_url=${encodeURIComponent(product.webUrl)};end`;
    return { ...product, href, opensApp: true };
  }
  return { ...product, href: product.webUrl, opensApp: os === 'ios' };
}
