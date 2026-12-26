export type FavItem = { platform: string; externalProductId: string; title: string; priceCny: number | null; imageUrl: string | null; sourceUrl: string | null };

type ProductLike = { id: string; sku?: string; title?: string; sourcePlatform?: string; sourceUrl?: string | null; priceCny?: string | number | null; remoteImage?: string | null; image?: { storageUrl?: string } | null };

const LS_KEY = 'mt_favorites';

export function useFavorites() {
  const auth = useDesktopAuth();
  const locale = useState<'fr' | 'mg'>('mada-locale');
  const favorites = useState<FavItem[]>('mada-favorites', () => []);
  const loaded = useState('mada-favorites-loaded', () => false);

  const keyOf = (f: { platform: string; externalProductId: string }) => `${f.platform}:${f.externalProductId}`;
  const favKeys = computed(() => new Set(favorites.value.map(keyOf)));
  const headers = () => ({ authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value || 'fr' });

  function productFav(p: ProductLike): FavItem {
    const raw = p.remoteImage || p.image?.storageUrl || '';
    let img = raw;
    const m = raw.match(/[?&]url=([^&]+)/);
    if (raw.includes('/api/products/image') && m) { try { img = decodeURIComponent(m[1]!); } catch { /* keep */ } }
    const price = Number.parseFloat(String(p.priceCny ?? ''));
    return {
      platform: p.sourcePlatform === 'ALIBABA_1688' || p.sourcePlatform === '1688' ? 'ALIBABA_1688' : 'TAOBAO',
      externalProductId: String(p.sku || p.id),
      title: p.title || '',
      priceCny: Number.isFinite(price) ? price : null,
      imageUrl: img.startsWith('http') ? img : null,
      sourceUrl: p.sourceUrl ?? null,
    };
  }

  const isFav = (p: ProductLike) => favKeys.value.has(keyOf(productFav(p)));

  function readLocal(): FavItem[] {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]') as FavItem[]; } catch { return []; }
  }

  async function load() {
    if (!import.meta.client) return;
    if (!auth.accessToken.value) { favorites.value = readLocal(); loaded.value = true; return; }
    try {
      const r = await $fetch<{ data: FavItem[] }>('/api/favorites', { headers: headers() });
      favorites.value = r.data || [];
    } catch { /* keep current */ }
    loaded.value = true;
  }

  async function toggle(p: ProductLike) {
    const item = productFav(p);
    const k = keyOf(item);
    const had = favKeys.value.has(k);
    favorites.value = had ? favorites.value.filter((f) => keyOf(f) !== k) : [item, ...favorites.value];
    if (!auth.accessToken.value) { localStorage.setItem(LS_KEY, JSON.stringify(favorites.value)); return; }
    try {
      if (had) await $fetch(`/api/favorites/${item.platform}/${encodeURIComponent(item.externalProductId)}`, { method: 'DELETE', headers: headers() });
      else await $fetch('/api/favorites', { method: 'POST', body: item, headers: headers() });
    } catch {
      favorites.value = had ? [item, ...favorites.value] : favorites.value.filter((f) => keyOf(f) !== k);
    }
  }

  async function syncAfterLogin() {
    const local = readLocal();
    try {
      const r = await $fetch<{ data: FavItem[] }>('/api/favorites/sync', { method: 'POST', body: { items: local }, headers: headers() });
      favorites.value = r.data || [];
      localStorage.removeItem(LS_KEY);
    } catch { /* ignore */ }
  }

  if (import.meta.client && !(window as unknown as { __madaFavWatch?: boolean }).__madaFavWatch) {
    (window as unknown as { __madaFavWatch?: boolean }).__madaFavWatch = true;
    watch(auth.accessToken, (t, old) => {
      if (t && !old) void syncAfterLogin();
      else if (!t && old) favorites.value = readLocal();
    });
  }

  return { favorites, favKeys, isFav, toggle, load, loaded, productFav, keyOf };
}
