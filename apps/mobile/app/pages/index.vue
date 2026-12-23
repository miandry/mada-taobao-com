<script setup lang="ts">
import { demoOrder, demoProducts, type DemoProduct } from '../data/demoProducts';

type Locale = 'fr' | 'mg';
type Tab = 'home' | 'search' | 'saved' | 'orders' | 'account';
type Screen = 'main' | 'product' | 'estimate' | 'shop' | 'cart';
type AppProduct = DemoProduct & { isDemo: boolean; providerProduct?: boolean; imageUrl?: string; imageUrls?: string[]; sku?: string; sourceUrl?: string; titleOriginal?: string; sellerName?: string; sellerId?: string; videoUrls?: string[]; brand?: string; shippingFrom?: string; stock?: number; minimumOrder?: number; attributeDetails?: string[]; skuVariants?: Array<{ id: string; label: string; price?: string; stock?: number; image?: string }> };
type HioBuyItem = { id: string; channel: '1688' | 'taobao'; source_product_id: string; source_url?: string; title?: { original?: string; translated?: string }; price?: { original_amount?: number; display_amount?: number; promotion_amount?: number; original_currency?: string }; image?: string; seller?: { name?: string } };
type CatalogResponse = { success: boolean; unavailable?: boolean; data?: { items: Array<{
  id: string; sku: string; title: string; description?: string | null; sourcePlatform: string; priceCny: string;
  image?: { storageUrl: string; altText?: string | null } | null; category?: { name: string } | null;
}> } };

const locale = useState<Locale>('mada-locale', () => 'fr');
const accessToken = useState<string>('mada-mobile-access-token', () => '');
const tab = ref<Tab>('search');
const screen = ref<Screen>('main');
const route = useRoute();
const ps = useProductSearch(locale);
const { q: search, channel: marketplace, mode: searchMode, busy: hioBuyBusy, error: hioBuyError, imagePreview: photoPreview, imageBusy, sort, priceMin, priceMax, total: resultTotal, searched } = ps;
const hioBuyResults = computed<AppProduct[] | null>(() => ps.items.value === null ? null : ps.items.value.map(mapHioBuyProduct));
const photoInput = ref<HTMLInputElement | null>(null);
const cameraInput = ref<HTMLInputElement | null>(null);
const showFilters = ref(false);
const selectedProduct = ref<AppProduct | null>(null);
const selectedImageIndex = ref(0);
const selectedVideoIndex = ref<number | null>(null);
const videoFailed = ref(false);
const selectedVideo = computed(() => selectedVideoIndex.value === null ? null : selectedProduct.value?.videoUrls?.[selectedVideoIndex.value] ?? null);
function showVideo(index: number) { selectedVideoIndex.value = index; videoFailed.value = false; }
function showImage(index: number) { selectedVideoIndex.value = null; selectedImageIndex.value = index; }
const selectedVariantIndex = ref(0);
const detailBusy = ref(false);
const selectedColor = ref(0);
const selectedSize = ref(0);
const quantity = ref(1);
const cart = useCart();
const cartReturn = ref<Screen>('main');
const canAddToCart = computed(() => Boolean(selectedProduct.value?.providerProduct && !selectedProduct.value.isDemo));
const minQuantity = computed(() => Math.max(1, selectedProduct.value?.minimumOrder || 1));
const cartSubtotal = computed(() => centsToString(cart.subtotalCents.value));
function mgaFromCents(cents: number) {
  if (!rmbToMga.value || !cents) return '';
  return new Intl.NumberFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 0 }).format(Math.round((cents * rmbToMga.value) / 100));
}
function formatCny(value: string | number) {
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value));
}
function addToCart() {
  const product = selectedProduct.value;
  if (!product || !canAddToCart.value) return;
  const variant = currentSkuVariant.value;
  const ok = cart.add({
    platform: product.sourcePlatform === '1688' ? '1688' : 'taobao',
    externalProductId: String(product.id),
    skuId: variant?.id || undefined,
    skuLabel: variant?.label,
    title: product.title,
    image: variant?.image || product.imageUrls?.[0] || product.imageUrl,
    unitPriceCny: variant?.price || product.priceCny,
    quantity: quantity.value,
    minOrder: product.minimumOrder || undefined,
    sourceUrl: product.sourceUrl,
  });
  notify(ok
    ? (locale.value === 'mg' ? `Tafiditra ao anaty harona (${quantity.value})` : `Ajouté au panier (${quantity.value})`)
    : (locale.value === 'mg' ? 'Tsy azo ampidirina: feno ny harona (50 entana farafahabetsany).' : 'Impossible d’ajouter : le panier est plein (50 articles maximum).'));
}
function openCart() {
  if (screen.value !== 'cart') cartReturn.value = screen.value;
  screen.value = 'cart';
  window.scrollTo({ top: 0 });
}
const toast = ref('');
const loginMode = ref<'login' | 'register'>('login');
const loginIdentifier = ref('');
const loginPassword = ref('');
const registerFirstName = ref('');
const registerLastName = ref('');
const registerEmail = ref('');
const authBusy = ref(false);
const authMessage = ref('');

const copy = computed(() => locale.value === 'mg' ? {
  home: 'Home', searchTab: 'Hitady', saved: 'Vokatra', savedTitle: 'Vokatra', savedEmpty: 'Tsy mbola misy vokatra', loadMore: 'Hita bebe kokoa', orders: 'Kaomandy', account: 'Kaonty',
  hero: 'Mitadiava sy manafatra entana avy any Shina', search: 'Hitady vokatra…', photo: 'Mitadiava amin’ny sary',
  shortcuts: 'Fanampiana haingana', estimate: 'Tombam-bidy Ariary', track: 'Araho ny kaomandy', support: 'Fanampiana',
  categories: 'Sokajy be mpitia', seeAll: 'Hijery rehetra', group: 'Fividianana iarahana', groupText: 'Miaraha manafatra mba hitsitsiana amin’ny fitaterana.',
  popular: 'Vokatra voafantina', demo: 'MODE DEMO · OHATRA NOFORONINA', demoNote: 'Entana sy vidiny noforonina hanehoana ny fampiasa. Tsy tolotra avy amin’ny mpamatsy ireo.',
  unavailable: 'Tsy azo jerena vetivety ny katalaogy.', noResults: 'Tsy nahitana vokatra.',
  detail: 'Mombamomba ny vokatra', sourcePrice: 'Vidin’ny mpamatsy (CNY)', color: 'Loko', size: 'Habe', qty: 'Isany', calculate: 'Hijery tombam-bidy ohatra',
  exampleQuote: 'Ohatra tombam-bidy · entana 1', productPrice: 'Vidin’ny entana (Shina)', chinaShipping: 'Fitaterana ao Shina', serviceFee: 'Saran’ny MadaTaobao', intlShipping: 'Fitaterana iraisam-pirenena', total: 'Fitambarany ohatra',
  nonbinding: 'Ohatra noforonina ho an’ny demo ihany. Tsy vidiny farany ary tsy azo hanaovana baiko.', continue: 'Tombam-bidy tena izy tsy mbola mandeha',
  orderTitle: 'Fanaraha-maso ny kaomandy', orderNumber: 'Kaomandy', inTransit: 'Eny an-dalana', demoOrder: 'Fanaraha-maso ohatra · tsy kaomandy tena izy',
  accountTitle: 'Miarahaba anao', accountText: 'Midira hijerena ny kaontinao MadaTaobao.', email: 'Adiresy mailaka na finday', password: 'Teny miafina', firstName: 'Anarana', lastName: 'Fanampin’anarana', signIn: 'Hiditra', signUp: 'Hanokatra kaonty', noAccount: 'Tsy mbola manana kaonty?', hasAccount: 'Efa manana kaonty?',
  loginFailed: 'Tsy afaka nifandray tamin’ny kaonty. Andramo indray rehefa mandeha ny API.', registerOk: 'Voaray ny fangatahana. Jereo ny mailakao raha misy fanamarinana.',
  searchTitle: 'Mitadiava entana', back: 'Hiverina', linkTitle: 'Rohy Taobao / 1688', linkHint: 'Ampidiro eto ny rohy vokatra', linkSaved: 'Voatahiry vetivety amin’ity fitaovana ity ilay rohy.', photoHint: 'Fikarohana amin’ny sary: tsy mbola mandeha amin’ny demo.',
} : {
  home: 'Accueil', searchTab: 'Recherche', saved: 'Produits', savedTitle: 'Produits', savedEmpty: 'Aucun produit en base', loadMore: 'Charger plus', orders: 'Commandes', account: 'Compte',
  hero: 'Trouvez et commandez vos produits de Chine', search: 'Rechercher un produit…', photo: 'Rechercher par photo',
  shortcuts: 'Accès rapide', estimate: 'Prix estimé en Ariary', track: 'Suivi de commande', support: 'Assistance',
  categories: 'Catégories populaires', seeAll: 'Voir tout', group: 'Achat groupé', groupText: 'Commandez ensemble pour économiser sur le transport.',
  popular: 'Sélection pour vous', demo: 'MODE DÉMO · EXEMPLES FICTIFS', demoNote: 'Produits et prix fictifs pour illustrer l’application. Ce ne sont pas des offres fournisseurs.',
  unavailable: 'Le catalogue est momentanément indisponible.', noResults: 'Aucun produit trouvé.',
  detail: 'Détail du produit', sourcePrice: 'Prix fournisseur (CNY)', color: 'Couleur', size: 'Pointure', qty: 'Quantité', calculate: 'Voir un exemple de prix',
  exampleQuote: 'Exemple de prix · 1 article', productPrice: 'Prix du produit (Chine)', chinaShipping: 'Transport en Chine', serviceFee: 'Frais de service MadaTaobao', intlShipping: 'Transport international', total: 'Total estimatif',
  nonbinding: 'Exemple fictif de démonstration. Ce n’est pas un prix garanti ni une commande.', continue: 'Demande réelle bientôt disponible',
  orderTitle: 'Suivi de ma commande', orderNumber: 'Commande', inTransit: 'En transit', demoOrder: 'Suivi de démonstration · commande fictive',
  accountTitle: 'Bienvenue', accountText: 'Connectez-vous pour retrouver votre compte MadaTaobao.', email: 'E-mail ou téléphone', password: 'Mot de passe', firstName: 'Prénom', lastName: 'Nom', signIn: 'Se connecter', signUp: 'Créer un compte', noAccount: 'Pas encore de compte ?', hasAccount: 'Déjà un compte ?',
  loginFailed: 'Connexion impossible. Réessayez lorsque l’API sera disponible.', registerOk: 'Demande reçue. Vérifiez votre e-mail pour la confirmation.',
  searchTitle: 'Rechercher un produit', back: 'Retour', linkTitle: 'Lien Taobao / 1688', linkHint: 'Collez le lien du produit ici', linkSaved: 'Lien conservé temporairement sur cet appareil.', photoHint: 'La recherche visuelle n’est pas encore activée dans la démo.',
});

const query = computed(() => ({ locale: locale.value, pageSize: '24' }));
const { data: catalog, pending, error } = await useFetch<CatalogResponse>('/api/catalog', { query, watch: [query], default: () => ({ success: false }) });
const { data: exchangeRateResponse } = await useFetch<{ data?: { effectiveRate?: string } | null }>('/api/exchange-rate', { default: () => ({ data: null }) });
const rmbToMga = computed(() => Number(exchangeRateResponse.value?.data?.effectiveRate) || null);
const liveProducts = computed<AppProduct[]>(() => (catalog.value?.data?.items ?? []).map((product) => ({
  id: product.id, title: product.title, titleMg: product.title, category: product.category?.name ?? 'MadaTaobao', categoryMg: product.category?.name ?? 'MadaTaobao',
  sourcePlatform: product.sourcePlatform, priceCny: product.priceCny, priceMGAExample: '', icon: '📦', color: 'mint', swatches: [], sizes: [], rating: '', reviews: 0, sold: 0,
  description: product.description ?? '', descriptionMg: product.description ?? '', variants: [], isDemo: false, imageUrl: product.image?.storageUrl, sku: product.sku,
})));
const usingDemo = computed(() => import.meta.dev && liveProducts.value.length === 0 && hioBuyResults.value === null && !search.value.trim());
const products = computed<AppProduct[]>(() => hioBuyResults.value ?? (liveProducts.value.length ? liveProducts.value : (usingDemo.value ? demoProducts.map((product) => ({ ...product, isDemo: true })) : [])));
const filteredProducts = computed(() => {
  if (hioBuyResults.value) return hioBuyResults.value;
  const term = search.value.trim().toLocaleLowerCase(locale.value === 'mg' ? 'mg-MG' : 'fr-FR');
  return term ? products.value.filter((product) => `${product.title} ${product.category}`.toLocaleLowerCase().includes(term)) : products.value;
});
const currentTitle = computed(() => selectedProduct.value ? (locale.value === 'mg' ? selectedProduct.value.titleMg : selectedProduct.value.title) : '');
const currentSkuVariant = computed(() => selectedProduct.value?.skuVariants?.[selectedVariantIndex.value]);
const currentProductImage = computed(() => currentSkuVariant.value?.image || selectedProduct.value?.imageUrls?.[selectedImageIndex.value] || selectedProduct.value?.imageUrl);
const currentProductPrice = computed(() => currentSkuVariant.value?.price || selectedProduct.value?.priceCny || '—');
const demoQuote = computed(() => {
  const p = selectedProduct.value;
  if (!p?.isDemo) return null;
  const line = p.id === 'demo-sneakers'
    ? ['58 900', '5 200', '7 000', '28 000', '99 100']
    : p.id === 'demo-bag'
      ? ['37 000', '4 000', '6 000', '25 400', '72 400']
      : p.id === 'demo-lamp'
        ? ['27 500', '3 800', '6 500', '27 000', '64 800']
        : ['52 000', '4 500', '6 000', '26 000', '88 500'];
  return line;
});

function notify(message: string) {
  toast.value = message;
  window.setTimeout(() => { toast.value = ''; }, 2600);
}

function numericPrice(value: string | number | undefined) {
  if (typeof value === 'number') return value;
  return Number(String(value ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
}

function formatMgaPrice(value: string | number | undefined) {
  if (!rmbToMga.value || !numericPrice(value)) return '';
  return new Intl.NumberFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 0 }).format(numericPrice(value) * rmbToMga.value);
}

function setLocale(value: Locale) {
  locale.value = value;
  if (import.meta.client) {
    localStorage.setItem('mada-locale', value);
    document.documentElement.lang = value;
  }
}

type SavedItem = { id: string; title: string; titleFr?: string; externalProductId?: string; priceCny: string; sourcePlatform: string; sourceUrl: string | null; image: { storageUrl: string } | null };
const savedItems = ref<SavedItem[]>([]);
const savedPage = ref(0);
const savedPages = ref(1);
const savedBusy = ref(false);
const savedSearch = ref('');
function savedChannel(item: SavedItem) { return item.sourcePlatform === 'ALIBABA_1688' || item.sourcePlatform === '1688' ? '1688' : 'taobao'; }
async function translateSaved(items: SavedItem[]) {
  const queue = items.filter((item) => item.externalProductId);
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        const res = await $fetch<{ title: string | null }>('/api/products/title-fr', { method: 'POST', body: { channel: savedChannel(item), id: item.externalProductId } });
        if (res?.title) { const target = savedItems.value.find((entry) => entry.id === item.id); if (target) target.titleFr = res.title; }
      } catch { /* keep original title */ }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
function openSaved(item: SavedItem) {
  const title = item.titleFr || item.title;
  const amount = Number(item.priceCny) || 0;
  void openProduct(mapHioBuyProduct({
    id: item.externalProductId || item.id, source_product_id: item.externalProductId, channel: savedChannel(item), source_url: item.sourceUrl,
    title: { original: item.title, translated: title }, price: { amount }, image: item.image?.storageUrl,
  }));
}
async function loadSaved(reset = false) {
  if (savedBusy.value) return;
  if (reset) { savedItems.value = []; savedPage.value = 0; savedPages.value = 1; }
  if (savedPage.value >= savedPages.value) return;
  savedBusy.value = true;
  try {
    const res: any = await $fetch('/api/saved-products', { query: { page: savedPage.value + 1, pageSize: 24, search: savedSearch.value || undefined } });
    const fresh: SavedItem[] = res?.data?.items ?? [];
    savedItems.value.push(...fresh);
    void translateSaved(fresh);
    savedPage.value += 1;
    savedPages.value = res?.data?.pagination?.pageCount ?? 1;
  } catch { /* keep list */ } finally { savedBusy.value = false; }
}
function openTab(value: Tab) {
  if (value === 'saved' && !savedItems.value.length) loadSaved(true);
  screen.value = 'main';
  tab.value = value;
}

const searchModes = computed(() => [
  { id: 'keyword' as const, icon: '⌕', label: locale.value === 'mg' ? 'Teny' : 'Mots-clés' },
  { id: 'image' as const, icon: '▧', label: locale.value === 'mg' ? 'Sary' : 'Photo' },
  { id: 'imageUrl' as const, icon: '⧉', label: locale.value === 'mg' ? 'URL sary' : 'URL d’image' },
  { id: 'link' as const, icon: '↗', label: locale.value === 'mg' ? 'Rohy' : 'Lien produit' },
]);
const searchPlaceholder = computed(() => {
  const mg = locale.value === 'mg';
  if (searchMode.value === 'image') return mg ? 'Teny fanampiny (tsy voatery)…' : 'Mot-clé pour affiner (facultatif)…';
  if (searchMode.value === 'imageUrl') return mg ? 'Apetaho ny adiresin’ny sary (https://…)' : 'Collez l’adresse d’une image (https://…)';
  if (searchMode.value === 'link') return mg ? 'Apetaho rohy Taobao, Tmall na 1688' : 'Collez un lien Taobao, Tmall ou 1688';
  return mg ? 'Inona no tadiavinao?' : 'Que cherchez-vous ?';
});
const resultSummary = computed(() => {
  const done = searched.value;
  if (!done || done.mode === 'link') return '';
  const mg = locale.value === 'mg';
  const source = done.channel === '1688' ? '1688' : 'Taobao';
  const count = new Intl.NumberFormat(mg ? 'mg-MG' : 'fr-FR').format(resultTotal.value);
  if (done.mode === 'keyword') return mg ? `${count} valiny ao amin’ny ${source}` : `${count} ${resultTotal.value > 1 ? 'résultats' : 'résultat'} sur ${source}`;
  return mg ? `${count} vokatra mitovy ao amin’ny ${source}` : `${count} produits similaires sur ${source}`;
});

function selectSearchMode(mode: 'keyword' | 'image' | 'imageUrl' | 'link') {
  ps.setMode(mode);
}

function setSort(value: '' | 'PRICE_ASC' | 'PRICE_DESC') {
  if (sort.value === value) return;
  sort.value = value;
  void ps.applyFilters();
}

async function applyPriceFilter() {
  showFilters.value = false;
  await ps.applyFilters();
}

function resetSearch() {
  ps.clearResults();
  ps.clearImage();
  search.value = '';
  sort.value = '';
  priceMin.value = '';
  priceMax.value = '';
  void navigateTo({ query: {} }, { replace: true });
}

watch(ps.detail, (item) => {
  if (!item) return;
  void openProduct(mapHioBuyProduct(item), false);
});

async function openProduct(product: AppProduct, loadDetail = true) {
  productFromShop.value = false;
  selectedProduct.value = product;
  selectedImageIndex.value = 0;
  selectedVideoIndex.value = null;
  selectedVariantIndex.value = Math.max(0, product.skuVariants?.findIndex((variant) => variant.stock !== 0) ?? 0);
  selectedColor.value = 0;
  selectedSize.value = Math.max(0, product.sizes.indexOf('42'));
  quantity.value = Math.max(1, product.minimumOrder || 1);
  screen.value = 'product';
  if (!loadDetail || !product.providerProduct || product.isDemo) return;
  detailBusy.value = true;
  try {
    const channel = product.sourcePlatform === '1688' ? '1688' : 'taobao';
    const result = await $fetch<{ product?: any }>('/api/products/detail', { method: 'POST', body: { channel, id: product.id, language: locale.value } });
    const detail = mapHioBuyProduct(result.product ?? result);
    selectedProduct.value = { ...product, ...detail, id: product.id, providerProduct: true, imageUrl: detail.imageUrl || product.imageUrl, imageUrls: detail.imageUrls?.length ? detail.imageUrls : product.imageUrls };
    quantity.value = Math.max(1, selectedProduct.value.minimumOrder || 1);
    selectedVariantIndex.value = Math.max(0, selectedProduct.value.skuVariants?.findIndex((variant) => variant.stock !== 0) ?? 0);
  } catch (error: any) {
    notify(error?.data?.statusMessage || (locale.value === 'mg' ? 'Tsy voaray ny antsipiriany feno.' : 'Les détails complets ne sont pas disponibles.'));
  } finally { detailBusy.value = false; }
}

async function searchHioBuy() {
  if (searchMode.value === 'image' && !photoPreview.value) { photoInput.value?.click(); return; }
  tab.value = 'search';
  await ps.submit();
}

function proxyProductImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  let source = value.trim();
  if (source.startsWith('/') && !source.startsWith('//')) return source;
  if (/^https?:\/\/(www\.)?(mada-taobao\.com|[a-z0-9-]+\.mada-taobao\.com)\//i.test(source)) return source;
  if (source.startsWith('//')) source = `https:${source}`;
  else if (source.startsWith('http://')) source = `https://${source.slice(7)}`;
  return `/api/products/image?url=${encodeURIComponent(source)}`;
}

function mapHioBuyProduct(item: any): AppProduct {
  const amount = item.price?.promotion_amount ?? item.price?.display_amount ?? item.price?.original_amount ?? item.price?.amount ?? 0;
  const title = item.title?.translated || item.title?.original || item.title || item.source_product_id || 'Product';
  const imageValues = [item.image, item.image_url, ...(Array.isArray(item.images) ? item.images.map((image: any) => typeof image === 'string' ? image : image?.url) : []), ...(Array.isArray(item.variants) ? item.variants.map((variant: any) => variant.image) : [])].filter((image): image is string => typeof image === 'string' && image.length > 0);
  const imageUrls = [...new Set(imageValues.map(proxyProductImage).filter((image): image is string => Boolean(image)))];
  const source = item.channel || item.source || '1688';
  const plainText = (value: any) => {
    const text = typeof value === 'string' ? value : value?.translated || value?.original || '';
    return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const skuVariants = (Array.isArray(item.variants) ? item.variants : []).map((variant: any) => {
    const attributes = Array.isArray(variant.attributes) ? variant.attributes.map((attribute: any) => `${attribute.name || attribute.original_name || ''}: ${attribute.value || attribute.original_value || ''}`.replace(/^:\s*/, '').trim()) : [];
    const variantPrice = variant.price?.promotion_amount ?? variant.price?.display_amount ?? variant.price?.original_amount;
    return { id: String(variant.sku_id || variant.upstream_sku_id || ''), label: attributes.join(' · ') || String(variant.sku_id || 'Option'), price: variantPrice == null ? undefined : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(Number(variantPrice)), stock: Number(variant.stock ?? 0), image: proxyProductImage(variant.image) };
  });
  return {
    id: String(item.id || item.source_product_id || item.product_id || title), title, titleMg: title,
    category: item.seller?.name || source, categoryMg: item.seller?.name || source,
    sourcePlatform: source === '1688' ? '1688' : 'TAOBAO', priceCny: new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(Number(amount)),
    priceMGAExample: '', icon: '📦', color: 'mint', swatches: [], sizes: [], rating: '', reviews: 0, sold: 0,
    description: plainText(item.description), descriptionMg: plainText(item.description), variants: [],
    isDemo: false, providerProduct: true, imageUrl: imageUrls[0], imageUrls, sku: String(item.source_product_id || item.id || ''), sourceUrl: item.source_url,
    titleOriginal: item.title?.original && item.title.original !== title ? item.title.original : undefined,
    sellerName: item.seller?.name, sellerId: item.seller?.id ? String(item.seller.id) : undefined, videoUrls: productVideoUrls(item.videos), brand: item.metadata?.brand, shippingFrom: item.shipping?.shipping_from,
    stock: skuVariants.length ? skuVariants.reduce((total: number, variant: any) => total + (variant.stock || 0), 0) : undefined,
    minimumOrder: Number(item.min_order_quantity || item.order_quantity_multiple || 1),
    attributeDetails: (Array.isArray(item.attributes) ? item.attributes : []).map((attribute: any) => `${attribute.name || attribute.original_name || ''}: ${attribute.value || attribute.original_value || ''}`.replace(/^:\s*/, '').trim()).filter(Boolean),
    skuVariants,
  };
}

function hideBrokenImage(event: Event) {
  const image = event.target as HTMLImageElement;
  image.style.display = 'none';
  image.parentElement?.classList.remove('image-loaded');
}

function markImageLoaded(event: Event) {
  (event.target as HTMLImageElement).parentElement?.classList.add('image-loaded');
}

const userAgent = ref('');
const supplierLink = computed(() => supplierAppLink(selectedProduct.value?.sourceUrl, userAgent.value));

const shopSeller = ref<{ id: string; name: string } | null>(null);
const shopItems = ref<AppProduct[]>([]);
const shopTotal = ref(0);
const shopBusy = ref(false);
const shopError = ref('');
const shopSort = ref<'' | 'PRICE_ASC' | 'PRICE_DESC'>('');
const productFromShop = ref(false);
const shopPage = ref(1);
const shopHasNext = ref(false);
const shopMoreBusy = ref(false);
const shopPrice = (product: any) => Number(String(product.priceCny).replace(/\s/g, '').replace(',', '.')) || 0;

const canOpenShop = computed(() => Boolean(selectedProduct.value?.sellerId && selectedProduct.value.sourcePlatform === '1688' && !selectedProduct.value.isDemo));

async function loadShop(more = false) {
  if (!shopSeller.value || shopMoreBusy.value) return;
  const page = more ? shopPage.value + 1 : 1;
  if (more) shopMoreBusy.value = true; else shopBusy.value = true;
  shopError.value = '';
  try {
    const result = await $fetch<{ items?: any[]; total?: number; has_next?: boolean }>('/api/products/shop-items', { method: 'POST', body: { channel: '1688', seller_id: shopSeller.value.id, sort: shopSort.value || undefined, page, language: locale.value } });
    const items = (result.items ?? []).map(mapHioBuyProduct);
    const seen = new Set(more ? shopItems.value.map((item) => item.id) : []);
    let merged = more ? [...shopItems.value, ...items.filter((item) => !seen.has(item.id))] : items;
    if (more && shopSort.value) merged = [...merged].sort((a, b) => (shopPrice(a) - shopPrice(b)) * (shopSort.value === 'PRICE_ASC' ? 1 : -1));
    shopItems.value = merged;
    shopPage.value = page;
    shopTotal.value = result.total ?? shopItems.value.length;
    shopHasNext.value = page < 10 && items.length > 0 && (result.has_next ?? shopItems.value.length < shopTotal.value);
  } catch (error: any) {
    if (more) { notify(locale.value === 'mg' ? 'Tsy voaray ny vokatra fanampiny. Andramo indray.' : 'Impossible de charger plus de produits. Réessayez.'); return; }
    shopItems.value = [];
    shopError.value = locale.value === 'mg' ? 'Tsy azo jerena aloha ny vokatry ny fivarotana. Andramo indray.' : 'Les produits de la boutique ne sont pas disponibles pour le moment. Réessayez.';
  } finally { shopBusy.value = false; shopMoreBusy.value = false; }
}

function openShop() {
  const product = selectedProduct.value;
  if (!product?.sellerId) return;
  if (shopSeller.value?.id !== product.sellerId) {
    shopSeller.value = { id: product.sellerId, name: product.sellerName || '' };
    shopItems.value = [];
    shopSort.value = '';
  }
  screen.value = 'shop';
  window.scrollTo({ top: 0 });
  if (!shopItems.value.length) loadShop();
}

function setShopSort(value: '' | 'PRICE_ASC' | 'PRICE_DESC') {
  if (shopSort.value === value) return;
  shopSort.value = value;
  loadShop();
}

function openShopProduct(product: AppProduct) {
  void openProduct(product);
  productFromShop.value = true;
}

function goBack() {
  if (screen.value === 'cart') { screen.value = cartReturn.value; return; }
  if (screen.value === 'shop') { screen.value = 'product'; return; }
  if (screen.value === 'product' && productFromShop.value) { productFromShop.value = false; screen.value = 'shop'; return; }
  screen.value = screen.value === 'estimate' ? 'product' : 'main';
  if (screen.value === 'main') tab.value = 'home';
}

async function handlePhoto(event: Event) {
  const input = event.target as HTMLInputElement;
  const ok = await ps.setImageFile(input.files?.[0]);
  input.value = '';
  if (!ok) { if (ps.error.value) notify(ps.error.value); return; }
  screen.value = 'main';
  tab.value = 'search';
  await ps.submit();
}

async function submitAuth() {
  authBusy.value = true;
  authMessage.value = '';
  try {
    if (loginMode.value === 'login') {
      const result = await $fetch<{ data: { accessToken: string } }>('/api/auth/login', {
        method: 'POST', body: { identifier: loginIdentifier.value, password: loginPassword.value }, headers: { 'x-locale': locale.value },
      });
      accessToken.value = result.data.accessToken;
      authMessage.value = locale.value === 'mg' ? 'Tafiditra soa aman-tsara ianao.' : 'Vous êtes connecté.';
    } else {
      await $fetch('/api/auth/register', {
        method: 'POST', body: { email: registerEmail.value, password: loginPassword.value, firstName: registerFirstName.value, lastName: registerLastName.value, locale: locale.value },
      });
      authMessage.value = copy.value.registerOk;
    }
  } catch {
    authMessage.value = copy.value.loginFailed;
  } finally {
    authBusy.value = false;
  }
}

type FavItem = { platform: string; externalProductId: string; title: string; priceCny: number | null; imageUrl: string | null; sourceUrl: string | null };
const favorites = ref<FavItem[]>([]);
const favKey = (platform: string, id: string) => `${platform}:${id}`;
const favSet = computed(() => new Set(favorites.value.map((f) => favKey(f.platform, f.externalProductId))));
function productFav(product: AppProduct): FavItem {
  let image = product.imageUrl || '';
  try { if (image.includes('/api/products/image')) image = decodeURIComponent(new URL(image, 'http://x').searchParams.get('url') || ''); } catch { image = ''; }
  const price = Number(String(product.priceCny).replace(/\s/g, '').replace(',', '.'));
  return { platform: product.sourcePlatform === '1688' ? 'ALIBABA_1688' : 'TAOBAO', externalProductId: String(product.sku || product.id), title: product.title, priceCny: Number.isFinite(price) ? price : null, imageUrl: image.startsWith('http') ? image : null, sourceUrl: product.sourceUrl || null };
}
const isFav = (product: AppProduct) => { const f = productFav(product); return favSet.value.has(favKey(f.platform, f.externalProductId)); };
function saveLocalFavs() { try { localStorage.setItem('mt_favorites', JSON.stringify(favorites.value)); } catch { /* storage full */ } }
const authHeaders = () => ({ authorization: `Bearer ${accessToken.value}`, 'x-locale': locale.value });
async function toggleFav(product: AppProduct) {
  const f = productFav(product);
  const exists = favSet.value.has(favKey(f.platform, f.externalProductId));
  favorites.value = exists ? favorites.value.filter((x) => favKey(x.platform, x.externalProductId) !== favKey(f.platform, f.externalProductId)) : [f, ...favorites.value];
  if (!accessToken.value) { saveLocalFavs(); return; }
  try {
    if (exists) await $fetch(`/api/favorites/${encodeURIComponent(f.platform)}/${encodeURIComponent(f.externalProductId)}`, { method: 'DELETE', headers: authHeaders() });
    else await $fetch('/api/favorites', { method: 'POST', body: f, headers: authHeaders() });
  } catch { /* keep optimistic state */ }
}
async function syncFavsAfterLogin() {
  let local: FavItem[] = [];
  try { local = JSON.parse(localStorage.getItem('mt_favorites') || '[]'); } catch { /* ignore */ }
  try {
    const res = await $fetch<{ data: FavItem[] }>('/api/favorites/sync', { method: 'POST', body: { items: local }, headers: authHeaders() });
    favorites.value = res.data;
    localStorage.removeItem('mt_favorites');
  } catch { /* retry on next login */ }
}
watch(accessToken, (token, previous) => {
  if (token && !previous) void syncFavsAfterLogin();
  if (!token && previous) favorites.value = [];
});

async function logoutSession() {
  try {
    await $fetch('/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${accessToken.value}`, 'x-locale': locale.value } });
  } finally {
    accessToken.value = '';
    authMessage.value = '';
  }
}

onMounted(() => {
  userAgent.value = navigator.userAgent;
  cart.load();
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
  if (route.query.mode) { tab.value = 'search'; void ps.restoreFromQuery(); }
  if (route.query.tab === 'account') { tab.value = 'account'; void navigateTo({ path: '/', query: {} }, { replace: true }); }
  if (!accessToken.value) {
    try { favorites.value = JSON.parse(localStorage.getItem('mt_favorites') || '[]'); } catch { /* ignore */ }
    void $fetch<{ data: { accessToken: string } }>('/api/auth/refresh', { method: 'POST', headers: { 'x-locale': locale.value } })
      .then((result) => { accessToken.value = result.data.accessToken; })
      .catch(() => {});
  }
});

useSeoMeta({ title: () => locale.value === 'fr' ? 'MadaTaobao — Application mobile' : 'MadaTaobao — Rindranasa finday' });
</script>

<template>
  <div class="app-frame" :class="{ 'detail-frame': screen !== 'main' }">
    <div class="status-bar" aria-hidden="true"><span>9:41</span><span class="status-icons">● ▰ ▴ 92%</span></div>

    <header class="app-bar" :class="{ 'app-bar-dark': (tab === 'home' || tab === 'search') && screen === 'main' }">
      <button v-if="screen !== 'main'" class="icon-button back-button" :aria-label="copy.back" @click="goBack">‹</button>
      <button v-else class="brand-icon" aria-label="MadaTaobao accueil" @click="openTab('home')"><span class="brand-bag">⌑</span></button>
      <div class="brand-lockup" @click="openTab('home')"><strong>Mada<span>Taobao</span></strong><small>{{ locale === 'mg' ? 'Mividiana any Shina. Mandoava Ariary.' : 'Achetez en Chine. Payez en Ariary.' }}</small></div>
      <template v-if="screen === 'main' && tab === 'home'">
        <div class="locale-toggle" aria-label="Choisir la langue">
          <button :class="{ chosen: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
          <button :class="{ chosen: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
        </div>
        <button class="icon-button bell-button" :aria-label="locale === 'mg' ? 'Fampandrenesana' : 'Notifications'" @click="notify(locale === 'mg' ? 'Tsy misy vaovao amin’izao.' : 'Aucune nouvelle notification.')">♧<i></i></button>
      </template>
      <h1 v-else class="screen-title">{{ screen === 'cart' ? (locale === 'mg' ? 'Harona' : 'Panier') : screen === 'shop' ? (locale === 'mg' ? 'Fivarotana' : 'Boutique') : screen === 'product' ? copy.detail : screen === 'estimate' ? copy.exampleQuote : tab === 'search' ? copy.searchTitle : tab === 'saved' ? copy.savedTitle : tab === 'orders' ? copy.orderTitle : copy.accountTitle }}</h1>
      <div v-if="screen !== 'main' && screen !== 'cart'" class="app-bar-actions"><button class="icon-button" :aria-label="locale === 'mg' ? 'Zarao' : 'Partager'" @click="notify(locale === 'mg' ? 'Azo zaraina rehefa avoaka ny entana.' : 'Le partage sera disponible après publication.')">↗</button><button class="icon-button" :aria-label="locale === 'mg' ? 'Tiana' : 'Favori'" @click="notify(locale === 'mg' ? 'Voatahiry ao amin’ny lisitra demo.' : 'Ajouté aux favoris de démonstration.')">♡</button></div>
      <button v-if="screen !== 'cart'" class="icon-button cart-button" :aria-label="locale === 'mg' ? `Harona, entana ${cart.count.value}` : `Panier, ${cart.count.value} article(s)`" @click="openCart"><span aria-hidden="true">🛒</span><b v-if="cart.count.value" class="cart-badge">{{ cart.count.value > 99 ? '99+' : cart.count.value }}</b></button>
    </header>

    <main class="app-content">
      <template v-if="screen === 'main' && tab === 'home'">
        <section class="home-hero">
          <div class="hero-copy"><p class="hero-eyebrow">MADA TAOBAO · MADAGASCAR</p><h2>{{ copy.hero }}</h2></div>
          <form class="search-panel hero-form" @submit.prevent="searchHioBuy">
            <div class="marketplace-switch" role="tablist" :aria-label="locale === 'mg' ? 'Tsena' : 'Marketplace'">
              <button type="button" role="tab" :class="{ active: marketplace === '1688' }" :aria-selected="marketplace === '1688'" @click="ps.setChannel('1688')">1688</button>
              <button type="button" role="tab" :class="{ active: marketplace === 'taobao' }" :aria-selected="marketplace === 'taobao'" @click="ps.setChannel('taobao')">Taobao</button>
            </div>
            <div class="search-box">
              <textarea v-model="search" class="search-textarea" rows="2" enterkeyhint="search" :inputmode="searchMode === 'imageUrl' || searchMode === 'link' ? 'url' : 'search'" :maxlength="searchMode === 'imageUrl' || searchMode === 'link' ? 2048 : 120" :aria-label="locale === 'mg' ? 'Fikarohana' : 'Recherche'" :placeholder="searchPlaceholder" @keydown.enter.exact.prevent="searchHioBuy" @paste="ps.handlePaste"></textarea>
              <button v-if="search" type="button" class="search-clear" :aria-label="locale === 'mg' ? 'Fafao' : 'Effacer'" @click="search = ''">×</button>
              <div v-if="searchMode === 'image'" class="photo-row">
                <div v-if="photoPreview" class="photo-thumb">
                  <img :src="photoPreview" :alt="locale === 'mg' ? 'Sary voafidy' : 'Image choisie'">
                  <button type="button" :aria-label="locale === 'mg' ? 'Esorina ny sary' : 'Retirer l’image'" @click="ps.clearImage()">×</button>
                </div>
                <button type="button" class="photo-source" :disabled="imageBusy" @click="cameraInput?.click()"><span aria-hidden="true">◉</span>{{ locale === 'mg' ? 'Fakantsary' : 'Caméra' }}</button>
                <button type="button" class="photo-source" :disabled="imageBusy" @click="photoInput?.click()"><span aria-hidden="true">▧</span>{{ locale === 'mg' ? 'Galeria' : 'Galerie' }}</button>
              </div>
              <p v-if="searchMode === 'image' && imageBusy" class="photo-status" role="status">{{ locale === 'mg' ? 'Eo am-panomanana ny sary…' : 'Préparation de l’image…' }}</p>
            </div>
            <div class="search-mode-row" role="group" :aria-label="locale === 'mg' ? 'Karazana fikarohana' : 'Type de recherche'">
              <button v-for="option in searchModes" :key="option.id" type="button" :class="{ active: searchMode === option.id }" :aria-pressed="searchMode === option.id" @click="selectSearchMode(option.id)"><span aria-hidden="true">{{ option.icon }}</span>{{ option.label }}</button>
            </div>
            <button class="marketplace-search" type="submit" :disabled="hioBuyBusy || imageBusy">{{ hioBuyBusy ? (locale === 'mg' ? 'Mitady…' : 'Recherche…') : (locale === 'mg' ? 'Hitady' : 'Rechercher') }}</button>
            <input ref="cameraInput" class="visually-hidden" type="file" accept="image/*" capture="environment" @change="handlePhoto">
          </form>
          <div class="hero-decoration" aria-hidden="true"><span>中</span><i>✦</i></div>
        </section>

        <section v-if="usingDemo" class="demo-banner"><span class="demo-dot"></span><div><strong>{{ copy.demo }}</strong><p>{{ copy.demoNote }}</p></div></section>


        <section class="shortcut-section">
          <h2 class="section-title">{{ copy.shortcuts }}</h2>
          <div class="shortcut-row"><button @click="selectedProduct = products[0] ?? null; screen = 'estimate'"><span class="shortcut-icon">▤</span><strong>{{ copy.estimate }}</strong></button><button @click="openTab('orders')"><span class="shortcut-icon">⬡</span><strong>{{ copy.track }}</strong></button><button @click="openTab('account')"><span class="shortcut-icon">♧</span><strong>{{ copy.support }}</strong></button></div>
        </section>

        <section class="category-section">
          <div class="section-heading"><h2 class="section-title">{{ copy.categories }}</h2><button class="see-all" @click="openTab('search')">{{ copy.seeAll }} ›</button></div>
          <div class="category-row"><button v-for="category in [{icon:'♧',fr:'Mode & accessoires',mg:'Akanjo'}, {icon:'▣',fr:'High-Tech & mobile',mg:'Teknolojia'}, {icon:'⌂',fr:'Maison & déco',mg:'Trano'}, {icon:'◉',fr:'Sport & loisirs',mg:'Fanatanjahantena'}]" :key="category.fr" @click="search = locale === 'mg' ? category.mg : category.fr; openTab('search')"><span>{{ category.icon }}</span><small>{{ locale === 'mg' ? category.mg : category.fr }}</small></button></div>
        </section>

        <section class="group-banner"><div class="group-symbol">♧</div><div><strong>{{ copy.group }}</strong><p>{{ copy.groupText }}</p></div><span class="group-arrow">›</span></section>

        <section class="product-section"><div class="section-heading"><h2 class="section-title">{{ copy.popular }}</h2><button class="see-all" @click="openTab('search')">{{ copy.seeAll }} ›</button></div>
          <div v-if="pending" class="inline-state search-loading" role="status"><span class="spinner" aria-hidden="true"></span>{{ locale === 'mg' ? 'Eo am-pamakiana…' : 'Chargement…' }}</div>
          <div v-else-if="filteredProducts.length" class="product-grid">
            <button v-for="product in filteredProducts.slice(0, 4)" :key="product.id" class="product-card" @click="openProduct(product)">
              <span v-if="product.isDemo" class="demo-chip">DEMO</span><span class="product-image" :class="`tone-${product.color}`"><span class="product-image-fallback">{{ product.icon }}</span><img v-if="product.imageUrl" :src="product.imageUrl" :alt="product.title" @load="markImageLoaded" @error="hideBrokenImage"></span>
              <span class="product-content"><strong>{{ locale === 'mg' ? product.titleMg : product.title }}</strong><small>¥ {{ product.priceCny }} · {{ product.sourcePlatform }}</small><small v-if="!product.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</small><span v-if="product.isDemo" class="stars">★ {{ product.rating }} <i>({{ product.reviews }})</i></span></span>
            </button>
          </div>
          <div v-else class="empty-products">{{ error || catalog?.unavailable ? copy.unavailable : copy.noResults }}</div>
        </section>
        <p v-if="usingDemo" class="demo-footer-note">{{ copy.demoNote }}</p>
      </template>

      <template v-else-if="screen === 'main' && tab === 'search'">
        <div class="search-page">
          <form class="search-panel" @submit.prevent="searchHioBuy">
            <div class="marketplace-switch" role="tablist" :aria-label="locale === 'mg' ? 'Tsena' : 'Marketplace'">
              <button type="button" role="tab" :class="{ active: marketplace === '1688' }" :aria-selected="marketplace === '1688'" @click="ps.setChannel('1688')">1688</button>
              <button type="button" role="tab" :class="{ active: marketplace === 'taobao' }" :aria-selected="marketplace === 'taobao'" @click="ps.setChannel('taobao')">Taobao</button>
            </div>
            <div class="search-box">
              <textarea v-model="search" class="search-textarea" rows="2" enterkeyhint="search" :inputmode="searchMode === 'imageUrl' || searchMode === 'link' ? 'url' : 'search'" :maxlength="searchMode === 'imageUrl' || searchMode === 'link' ? 2048 : 120" :aria-label="locale === 'mg' ? 'Fikarohana' : 'Recherche'" :placeholder="searchPlaceholder" @keydown.enter.exact.prevent="searchHioBuy" @paste="ps.handlePaste"></textarea>
              <button v-if="search" type="button" class="search-clear" :aria-label="locale === 'mg' ? 'Fafao' : 'Effacer'" @click="search = ''">×</button>
              <div v-if="searchMode === 'image'" class="photo-row">
                <div v-if="photoPreview" class="photo-thumb">
                  <img :src="photoPreview" :alt="locale === 'mg' ? 'Sary voafidy' : 'Image choisie'">
                  <button type="button" :aria-label="locale === 'mg' ? 'Esorina ny sary' : 'Retirer l’image'" @click="ps.clearImage()">×</button>
                </div>
                <button type="button" class="photo-source" :disabled="imageBusy" @click="cameraInput?.click()"><span aria-hidden="true">◉</span>{{ locale === 'mg' ? 'Fakantsary' : 'Caméra' }}</button>
                <button type="button" class="photo-source" :disabled="imageBusy" @click="photoInput?.click()"><span aria-hidden="true">▧</span>{{ locale === 'mg' ? 'Galeria' : 'Galerie' }}</button>
              </div>
              <p v-if="searchMode === 'image' && imageBusy" class="photo-status" role="status">{{ locale === 'mg' ? 'Eo am-panomanana ny sary…' : 'Préparation de l’image…' }}</p>
            </div>
            <div class="search-mode-row" role="group" :aria-label="locale === 'mg' ? 'Karazana fikarohana' : 'Type de recherche'">
              <button v-for="option in searchModes" :key="option.id" type="button" :class="{ active: searchMode === option.id }" :aria-pressed="searchMode === option.id" @click="selectSearchMode(option.id)"><span aria-hidden="true">{{ option.icon }}</span>{{ option.label }}</button>
            </div>
            <button class="marketplace-search" type="submit" :disabled="hioBuyBusy || imageBusy">{{ hioBuyBusy ? (locale === 'mg' ? 'Mitady…' : 'Recherche…') : (locale === 'mg' ? 'Hitady' : 'Rechercher') }}</button>
            <input ref="photoInput" class="visually-hidden" type="file" accept="image/*" @change="handlePhoto">
            <input ref="cameraInput" class="visually-hidden" type="file" accept="image/*" capture="environment" @change="handlePhoto">
          </form>

          <p v-if="hioBuyError" class="search-feedback" role="status">{{ hioBuyError }}</p>
          <div v-if="hioBuyBusy" class="inline-state search-loading" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>{{ locale === 'mg' ? 'Mitady ao amin’ny tsena…' : 'Recherche sur la marketplace…' }}</div><div v-if="hioBuyBusy" class="product-grid search-grid skeleton-grid" aria-hidden="true"><div v-for="n in 4" :key="n" class="skeleton-card"><span class="skeleton-image"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div></div>

          <section v-if="searched && searched.mode !== 'link' && !hioBuyBusy" class="results-bar">
            <div class="results-title">
              <img v-if="searched.mode === 'image' && photoPreview" :src="photoPreview" alt="">
              <div><strong>{{ searched.mode === 'keyword' ? (locale === 'mg' ? `« ${searched.q} »` : `« ${searched.q} »`) : (locale === 'mg' ? 'Fikarohana amin’ny sary' : 'Recherche par image') }}</strong><small v-if="resultSummary">{{ resultSummary }}</small></div>
              <button type="button" class="results-reset" @click="resetSearch">{{ locale === 'mg' ? 'Fafao' : 'Effacer' }}</button>
            </div>
            <div class="results-controls">
              <div class="sort-chips" role="group" :aria-label="locale === 'mg' ? 'Alahatra' : 'Trier'">
                <button type="button" :class="{ active: sort === '' }" :aria-pressed="sort === ''" @click="setSort('')">{{ locale === 'mg' ? 'Mifanaraka' : 'Pertinence' }}</button>
                <button type="button" :class="{ active: sort === 'PRICE_ASC' }" :aria-pressed="sort === 'PRICE_ASC'" @click="setSort('PRICE_ASC')">{{ locale === 'mg' ? 'Vidiny ↑' : 'Prix ↑' }}</button>
                <button type="button" :class="{ active: sort === 'PRICE_DESC' }" :aria-pressed="sort === 'PRICE_DESC'" @click="setSort('PRICE_DESC')">{{ locale === 'mg' ? 'Vidiny ↓' : 'Prix ↓' }}</button>
              </div>
              <button type="button" class="filter-toggle" :class="{ active: showFilters || priceMin || priceMax }" :aria-expanded="showFilters" @click="showFilters = !showFilters">¥ {{ locale === 'mg' ? 'Vidiny' : 'Prix' }}</button>
            </div>
            <form v-if="showFilters" class="price-row" @submit.prevent="applyPriceFilter">
              <input v-model="priceMin" type="number" min="0" step="0.01" inputmode="decimal" :placeholder="locale === 'mg' ? 'Kely ¥' : 'Min ¥'" :aria-label="locale === 'mg' ? 'Vidiny farany ambany' : 'Prix minimum'">
              <input v-model="priceMax" type="number" min="0" step="0.01" inputmode="decimal" :placeholder="locale === 'mg' ? 'Be ¥' : 'Max ¥'" :aria-label="locale === 'mg' ? 'Vidiny farany ambony' : 'Prix maximum'">
              <button type="submit">{{ locale === 'mg' ? 'Ampiharo' : 'Appliquer' }}</button>
            </form>
          </section>

          <div v-if="usingDemo && !searched" class="demo-banner compact-demo"><span class="demo-dot"></span><div><strong>{{ copy.demo }}</strong><p>{{ copy.demoNote }}</p></div></div>
          <div v-if="!hioBuyBusy && filteredProducts.length" class="product-grid search-grid"><div v-for="product in filteredProducts" :key="product.id" class="product-wrap"><button class="product-card" @click="openProduct(product)"><span v-if="product.isDemo" class="demo-chip">DEMO</span><span class="product-image" :class="`tone-${product.color}`"><span class="product-image-fallback">{{ product.icon }}</span><img v-if="product.imageUrl" :src="product.imageUrl" :alt="product.title" loading="lazy" @load="markImageLoaded" @error="hideBrokenImage"></span><span class="product-content"><strong>{{ locale === 'mg' ? product.titleMg : product.title }}</strong><small>¥ {{ product.priceCny }} · {{ product.sourcePlatform }}</small><small v-if="!product.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</small><span v-if="product.isDemo" class="stars">★ {{ product.rating }} <i>({{ product.reviews }})</i></span></span></button><button v-if="!product.isDemo" type="button" class="fav-btn" :class="{ on: isFav(product) }" :aria-pressed="isFav(product)" aria-label="Favori" @click.stop="toggleFav(product)">{{ isFav(product) ? '♥' : '♡' }}</button></div></div>
          <p v-else-if="!hioBuyError && !hioBuyBusy" class="empty-products">{{ copy.noResults }}</p>
        </div>
      </template>

      <template v-else-if="screen === 'main' && tab === 'saved'">
        <section class="search-page">
          <form class="search-form" @submit.prevent="loadSaved(true)"><input v-model="savedSearch" class="search-input" type="search" :placeholder="copy.searchTab"></form>
          <div v-if="savedItems.length" class="product-grid search-grid"><div v-for="product in savedItems" :key="product.id" class="product-wrap"><button type="button" class="product-card" @click="openSaved(product)"><span class="product-image"><img v-if="product.image" :src="product.image.storageUrl" :alt="product.title" loading="lazy" @load="markImageLoaded" @error="hideBrokenImage"></span><span class="product-content"><strong>{{ product.titleFr || product.title }}</strong><small>¥ {{ product.priceCny }} · {{ product.sourcePlatform }}</small><small v-if="rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</small></span></button></div></div>
          <p v-else-if="!savedBusy" class="empty-products">{{ copy.savedEmpty }}</p>
          <p v-if="savedBusy" aria-live="polite" class="inline-state search-loading" role="status"><span class="spinner" aria-hidden="true"></span>{{ locale === 'mg' ? 'Eo am-pamakiana ny vokatra…' : 'Chargement des produits…' }}</p><div v-if="savedBusy && !savedItems.length" class="product-grid search-grid skeleton-grid" aria-hidden="true"><div v-for="n in 4" :key="n" class="skeleton-card"><span class="skeleton-image"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div></div>
          <button v-if="!savedBusy && savedPage < savedPages" class="primary-button" @click="loadSaved()">{{ copy.loadMore }}</button>
        </section>
      </template>

      <template v-else-if="screen === 'main' && tab === 'orders'">
        <section class="demo-banner order-demo"><span class="demo-dot"></span><div><strong>{{ copy.demoOrder }}</strong><p>{{ copy.demoNote }}</p></div></section>
        <article class="order-card"><div class="order-card-top"><div class="order-box-icon">⬡</div><div><small>{{ copy.orderNumber }} n° {{ demoOrder.number }}</small><strong>{{ locale === 'mg' ? demoOrder.product.titleMg : demoOrder.product.title }}</strong><span class="transit-chip">{{ copy.inTransit }}</span></div></div><p class="order-date">1 article · {{ demoOrder.date }}</p></article>
        <section class="timeline-section"><h2 class="section-title">{{ locale === 'mg' ? 'Dingana amin’ny kaomandy' : 'Étapes de ma commande' }}</h2><ol class="timeline"><li v-for="(event, index) in demoOrder.events" :key="event.fr" :class="{ done: event.done, current: index === 3 }"><span class="timeline-dot">{{ event.done ? '✓' : '' }}</span><div><strong>{{ locale === 'mg' ? event.mg : event.fr }}</strong><small>{{ event.date }}</small><div v-if="index === 3" class="warehouse-photos"><span>📦</span><span>✓</span><span>MT</span></div></div></li></ol></section>
      </template>

      <template v-else-if="screen === 'main' && tab === 'account'">
        <section class="account-welcome"><div class="account-avatar">M</div><h2>{{ accessToken ? (locale === 'mg' ? 'Tafiditra ianao' : 'Vous êtes connecté') : copy.accountTitle }}</h2><p>{{ copy.accountText }}</p></section>
        <div v-if="!accessToken" class="auth-card"><div class="auth-switch"><button :class="{ active: loginMode === 'login' }" @click="loginMode = 'login'; authMessage = ''">{{ copy.signIn }}</button><button :class="{ active: loginMode === 'register' }" @click="loginMode = 'register'; authMessage = ''">{{ copy.signUp }}</button></div><div class="auth-google"><GoogleSignInButton :locale="locale" return-to="/?tab=account" /><FacebookSignInButton :locale="locale" return-to="/?tab=account" /><p class="auth-or"><span>{{ locale === 'mg' ? 'na' : 'ou' }}</span></p></div>
          <form @submit.prevent="submitAuth"><template v-if="loginMode === 'register'"><div class="form-row"><label><span>{{ copy.firstName }}</span><input v-model="registerFirstName" required autocomplete="given-name"></label><label><span>{{ copy.lastName }}</span><input v-model="registerLastName" required autocomplete="family-name"></label></div><label><span>{{ copy.email }}</span><input v-model="registerEmail" type="email" required autocomplete="email"></label></template><label v-else><span>{{ copy.email }}</span><input v-model="loginIdentifier" required autocomplete="username"></label><label><span>{{ copy.password }}</span><input v-model="loginPassword" type="password" required :minlength="loginMode === 'register' ? 12 : 1" autocomplete="current-password"></label><button class="primary-button auth-submit" :disabled="authBusy">{{ authBusy ? '…' : loginMode === 'login' ? copy.signIn : copy.signUp }}</button><p v-if="authMessage" class="auth-message" role="status">{{ authMessage }}</p></form>
          <p class="auth-toggle">{{ loginMode === 'login' ? copy.noAccount : copy.hasAccount }} <button @click="loginMode = loginMode === 'login' ? 'register' : 'login'; authMessage = ''">{{ loginMode === 'login' ? copy.signUp : copy.signIn }}</button></p>
        </div>
        <div class="account-menu"><button @click="notify(locale === 'mg' ? 'Ho ampidirina tsikelikely.' : 'Disponible prochainement.')"><span>⌖</span>{{ locale === 'mg' ? 'Adiresy' : 'Mes adresses' }}<i>›</i></button><button @click="notify(locale === 'mg' ? 'Ho ampidirina tsikelikely.' : 'Disponible prochainement.')"><span>◷</span>{{ locale === 'mg' ? 'Fanampiana' : 'Centre d’aide' }}<i>›</i></button><button v-if="accessToken" @click="logoutSession"><span>↪</span>{{ locale === 'mg' ? 'Hivoaka' : 'Se déconnecter' }}<i>›</i></button></div>
      </template>

      <template v-else-if="screen === 'product' && selectedProduct">
        <section class="detail-product"><div class="detail-image" :class="`tone-${selectedProduct.color}`"><span class="detail-image-fallback">{{ selectedProduct.icon }}</span><video v-if="selectedVideo" :key="selectedVideo" class="detail-video" :src="selectedVideo" :poster="selectedProduct.imageUrls?.[0]" controls playsinline preload="none" @error="videoFailed = true"></video><p v-if="selectedVideo && videoFailed" class="video-error" role="alert">{{ locale === 'mg' ? 'Tsy mety alefa ny horonantsary.' : 'La vidéo ne peut pas être lue.' }}</p><img v-else-if="currentProductImage" :src="currentProductImage" :alt="currentTitle" @load="markImageLoaded" @error="hideBrokenImage"><button v-if="!selectedVideo && selectedProduct.videoUrls?.length" type="button" class="video-badge" @click="showVideo(0)"><span aria-hidden="true">▶</span>{{ locale === 'mg' ? 'Horonantsary' : 'Vidéo' }}</button><span v-if="!selectedVideo" class="image-count">{{ selectedImageIndex + 1 }} / {{ selectedProduct.imageUrls?.length || 1 }}</span></div>
          <div v-if="(selectedProduct.imageUrls?.length || 0) > 1 || selectedProduct.videoUrls?.length" class="detail-gallery"><button v-for="(video, index) in selectedProduct.videoUrls || []" :key="video" type="button" class="video-thumb" :class="{ active: selectedVideoIndex === index }" :aria-label="locale === 'mg' ? 'Hijery ny horonantsary' : 'Voir la vidéo'" @click="showVideo(index)"><img v-if="selectedProduct.imageUrls?.[0]" :src="selectedProduct.imageUrls[0]" alt="" @error="hideBrokenImage"><span aria-hidden="true">▶</span></button><button v-for="(image, index) in selectedProduct.imageUrls" :key="image" :class="{ active: selectedVideoIndex === null && selectedImageIndex === index }" @click="showImage(index)"><img :src="image" :alt="`${currentTitle} ${index + 1}`" @error="hideBrokenImage"></button></div>
          <p v-if="detailBusy" class="inline-state search-loading" role="status"><span class="spinner" aria-hidden="true"></span>{{ locale === 'mg' ? 'Eo am-pamakiana ny antsipiriany feno…' : 'Chargement des détails complets…' }}</p>
          <div v-if="selectedProduct.isDemo" class="demo-detail-tag">{{ copy.demo }}</div><div class="detail-heading"><h2>{{ currentTitle }}</h2><p v-if="selectedProduct.titleOriginal" class="original-title">{{ selectedProduct.titleOriginal }}</p><p v-if="selectedProduct.isDemo">🌐 {{ locale === 'mg' ? 'Ohatra nadika avy amin’ny sinoa' : 'Exemple traduit du chinois' }}</p><div class="rating-row" v-if="selectedProduct.isDemo"><strong>★ {{ selectedProduct.rating }}</strong><span>({{ selectedProduct.reviews }} avis)</span><span class="sold-count">{{ selectedProduct.sold }} ventes</span></div></div>
          <div class="source-price"><span class="china-flag">🇨🇳</span><div><small>{{ copy.sourcePrice }}</small><strong>¥ {{ currentProductPrice }}</strong><small v-if="!selectedProduct.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(currentProductPrice) }} Ar</small></div><span v-if="selectedProduct.isDemo" class="demo-price">{{ selectedProduct.priceMGAExample }} Ar*</span></div>
          <div v-if="selectedProduct.isDemo && selectedProduct.swatches.length" class="option-section"><div class="option-label"><strong>{{ copy.color }}</strong><span>{{ selectedProduct.variants[selectedColor] }}</span></div><div class="swatch-row"><button v-for="(swatch, index) in selectedProduct.swatches" :key="swatch" :class="{ selected: selectedColor === index }" :style="{ '--swatch': swatch }" :aria-label="selectedProduct.variants[index]" @click="selectedColor = index"></button></div></div>
          <div v-if="selectedProduct.skuVariants?.length" class="option-section live-variants"><div class="option-label"><strong>{{ locale === 'mg' ? 'Safidio ny karazany' : 'Variantes disponibles' }}</strong><span>{{ selectedProduct.skuVariants.length }}</span></div><div class="live-variant-list"><button v-for="(variant, index) in selectedProduct.skuVariants" :key="variant.id || index" :class="{ selected: selectedVariantIndex === index, unavailable: variant.stock === 0 }" :disabled="variant.stock === 0" @click="selectedVariantIndex = index"><img v-if="variant.image" :src="variant.image" :alt="variant.label" @error="hideBrokenImage"><span>{{ variant.label }}</span><small v-if="variant.price">¥ {{ variant.price }}</small><small v-if="variant.stock !== undefined">{{ locale === 'mg' ? 'Tahiry' : 'Stock' }}: {{ variant.stock }}</small></button></div></div>
          <div v-if="selectedProduct.attributeDetails?.length || selectedProduct.sellerName || selectedProduct.minimumOrder" class="product-facts"><h3>{{ locale === 'mg' ? 'Antsipirian’ny vokatra' : 'Informations produit' }}</h3><p v-if="selectedProduct.sellerName"><strong>{{ locale === 'mg' ? 'Mpivarotra' : 'Vendeur' }} :</strong> {{ selectedProduct.sellerName }}</p><p v-if="selectedProduct.brand"><strong>{{ locale === 'mg' ? 'Marika' : 'Marque' }} :</strong> {{ selectedProduct.brand }}</p><p v-if="selectedProduct.shippingFrom"><strong>{{ locale === 'mg' ? 'Alefa avy any' : 'Expédié depuis' }} :</strong> {{ selectedProduct.shippingFrom }}</p><p v-if="selectedProduct.minimumOrder"><strong>{{ locale === 'mg' ? 'Kaomandy farany ambany' : 'Commande minimale' }} :</strong> {{ selectedProduct.minimumOrder }}</p><p v-if="selectedProduct.stock !== undefined"><strong>{{ locale === 'mg' ? 'Tahiry' : 'Stock' }} :</strong> {{ selectedProduct.stock }}</p><ul v-if="selectedProduct.attributeDetails?.length"><li v-for="attribute in selectedProduct.attributeDetails" :key="attribute">{{ attribute }}</li></ul><a v-if="supplierLink" class="supplier-app-link" :href="supplierLink.href" :target="supplierLink.href.startsWith('intent:') ? undefined : '_blank'" rel="noopener noreferrer"><span class="supplier-app-icon" aria-hidden="true">{{ supplierLink.app === '1688' ? '1688' : '淘' }}</span>{{ supplierLink.opensApp ? (locale === 'mg' ? `Sokafy ao amin’ny app ${supplierLink.app === '1688' ? '1688' : 'Taobao'}` : `Ouvrir dans l’app ${supplierLink.app === '1688' ? '1688' : 'Taobao'}`) : (locale === 'mg' ? 'Hijery amin’ny mpamatsy' : 'Voir chez le fournisseur') }} ↗</a><a v-else-if="selectedProduct.sourceUrl" :href="selectedProduct.sourceUrl" target="_blank" rel="noopener noreferrer">{{ locale === 'mg' ? 'Hijery amin’ny mpamatsy' : 'Voir chez le fournisseur' }} ↗</a><button v-if="canOpenShop" type="button" class="shop-items-button" @click="openShop"><span aria-hidden="true">店</span>{{ locale === 'mg' ? 'Hijery ny vokatra rehetra ao amin’ny fivarotana' : 'Voir les produits de la boutique' }}<span aria-hidden="true">›</span></button></div>
          <div v-if="selectedProduct.isDemo && selectedProduct.sizes.length > 1" class="option-section"><div class="option-label"><strong>{{ copy.size }}</strong><span>{{ selectedProduct.sizes[selectedSize] }}</span></div><div class="size-row"><button v-for="(size, index) in selectedProduct.sizes" :key="size" :class="{ selected: selectedSize === index }" @click="selectedSize = index">{{ size }}</button></div></div>
          <div class="quantity-row"><strong>{{ copy.qty }}<small v-if="minQuantity > 1" class="min-order">{{ locale === 'mg' ? `Farafahakeliny ${minQuantity}` : `Minimum ${minQuantity}` }}</small></strong><div class="quantity-control"><button :disabled="quantity <= minQuantity" :aria-label="locale === 'mg' ? 'Ahena' : 'Diminuer'" @click="quantity = Math.max(minQuantity, quantity - 1)">−</button><span>{{ quantity }}</span><button :disabled="quantity >= 999" :aria-label="locale === 'mg' ? 'Ampitomboina' : 'Augmenter'" @click="quantity = Math.min(999, quantity + 1)">+</button></div></div><button v-if="canAddToCart" type="button" class="estimate-link" @click="screen = 'estimate'">{{ copy.calculate }} →</button>
          <p class="detail-description">{{ locale === 'mg' ? selectedProduct.descriptionMg : selectedProduct.description }}</p>
          <p v-if="selectedProduct.isDemo" class="demo-footnote">* {{ copy.nonbinding }}</p>
        </section>
      </template>

      <template v-else-if="screen === 'cart'">
        <section class="search-page cart-screen">
          <div v-if="!cart.lines.value.length" class="cart-empty"><span aria-hidden="true">🛒</span><h2>{{ locale === 'mg' ? 'Foana ny haronanao' : 'Votre panier est vide' }}</h2><p>{{ locale === 'mg' ? 'Mitadiava vokatra ary tsindrio « Ampidiro ao anaty harona ».' : 'Cherchez un produit et touchez « Ajouter au panier ».' }}</p><button type="button" class="primary-button" @click="screen = 'main'; openTab('search')">{{ locale === 'mg' ? 'Hitady vokatra' : 'Rechercher un produit' }}</button></div>
          <template v-else>
            <p class="cart-count">{{ locale === 'mg' ? `Entana ${cart.count.value} · vokatra ${cart.lines.value.length}` : `${cart.count.value} article${cart.count.value > 1 ? 's' : ''} · ${cart.lines.value.length} produit${cart.lines.value.length > 1 ? 's' : ''}` }}</p>
            <article v-for="line in cart.lines.value" :key="line.key" class="cart-line">
              <span class="cart-thumb"><img v-if="line.image" :src="line.image" :alt="line.title" loading="lazy" @error="hideBrokenImage"><span v-else aria-hidden="true">📦</span></span>
              <div class="cart-line-body">
                <strong class="cart-line-title">{{ line.title }}</strong>
                <small v-if="line.skuLabel" class="cart-line-sku">{{ line.skuLabel }}</small>
                <small class="cart-line-unit">¥ {{ formatCny(line.unitPriceCny) }} · {{ line.platform === '1688' ? '1688' : 'Taobao' }}</small>
                <div class="cart-line-foot">
                  <div class="quantity-control cart-qty"><button :disabled="line.quantity <= (line.minOrder || 1)" :aria-label="locale === 'mg' ? 'Ahena' : 'Diminuer'" @click="cart.setQuantity(line.key, line.quantity - 1)">−</button><span>{{ line.quantity }}</span><button :disabled="line.quantity >= cart.maxQuantity" :aria-label="locale === 'mg' ? 'Ampitomboina' : 'Augmenter'" @click="cart.setQuantity(line.key, line.quantity + 1)">+</button></div>
                  <div class="cart-line-total"><strong>¥ {{ formatCny(centsToString(cart.lineTotalCents(line))) }}</strong><small v-if="mgaFromCents(cart.lineTotalCents(line))">≈ {{ mgaFromCents(cart.lineTotalCents(line)) }} Ar</small></div>
                </div>
              </div>
              <button type="button" class="cart-remove" :aria-label="locale === 'mg' ? 'Esory' : 'Retirer'" @click="cart.remove(line.key)">×</button>
            </article>
            <section class="cart-summary">
              <div><span>{{ locale === 'mg' ? 'Totaliny (CNY)' : 'Sous-total (CNY)' }}</span><strong>¥ {{ formatCny(cartSubtotal) }}</strong></div>
              <div v-if="mgaFromCents(cart.subtotalCents.value)"><span>{{ locale === 'mg' ? 'Tombana amin’ny Ariary' : 'Estimation en Ariary' }}</span><strong>≈ {{ mgaFromCents(cart.subtotalCents.value) }} Ar</strong></div>
              <p>ⓘ {{ locale === 'mg' ? 'Vidiny tombana ihany. Hojerena indray ny vidiny marina alohan’ny hanaovana kaomandy. Tsy tafiditra ny saran’ny serivisy sy ny fandefasana.' : 'Prix indicatifs, vérifiés avant commande. Frais de service et livraison non inclus.' }}</p>
              <p class="cart-device-note">{{ locale === 'mg' ? 'Voatahiry amin’ity fitaovana ity ihany ny harona.' : 'Le panier est enregistré sur cet appareil uniquement.' }}</p>
            </section>
          </template>
        </section>
      </template>
      <template v-else-if="screen === 'shop' && shopSeller">
        <section class="search-page shop-screen">
          <div class="shop-head"><span class="shop-avatar" aria-hidden="true">店</span><div><h2>{{ shopSeller.name || (locale === 'mg' ? 'Fivarotana 1688' : 'Boutique 1688') }}</h2><p v-if="!shopBusy && !shopError">{{ locale === 'mg' ? `Vokatra ${shopTotal} ao amin’ny fivarotana` : `${shopTotal} produit${shopTotal > 1 ? 's' : ''} dans cette boutique` }}</p></div></div>
          <div class="sort-chips shop-sort" role="group" :aria-label="locale === 'mg' ? 'Filaharana' : 'Trier'"><button v-for="option in [{ value: '', fr: 'Pertinence', mg: 'Mifanaraka' }, { value: 'PRICE_ASC', fr: 'Prix ↑', mg: 'Vidiny ↑' }, { value: 'PRICE_DESC', fr: 'Prix ↓', mg: 'Vidiny ↓' }]" :key="option.value" type="button" :class="{ active: shopSort === option.value }" :aria-pressed="shopSort === option.value" :disabled="shopBusy" @click="setShopSort(option.value as any)">{{ locale === 'mg' ? option.mg : option.fr }}</button></div>
          <p v-if="shopBusy" class="inline-state search-loading" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>{{ locale === 'mg' ? 'Eo am-pamakiana ny vokatry ny fivarotana…' : 'Chargement des produits de la boutique…' }}</p>
          <div v-if="shopBusy" class="product-grid search-grid skeleton-grid" aria-hidden="true"><div v-for="n in 4" :key="n" class="skeleton-card"><span class="skeleton-image"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span></div></div>
          <p v-else-if="shopError" class="search-feedback" role="alert">{{ shopError }} <button type="button" class="shop-retry" @click="loadShop()">{{ locale === 'mg' ? 'Andramo indray' : 'Réessayer' }}</button></p>
          <div v-else-if="shopItems.length" class="product-grid search-grid"><div v-for="product in shopItems" :key="product.id" class="product-wrap"><button class="product-card" @click="openShopProduct(product)"><span v-if="product.isDemo" class="demo-chip">DEMO</span><span class="product-image" :class="`tone-${product.color}`"><span class="product-image-fallback">{{ product.icon }}</span><img v-if="product.imageUrl" :src="product.imageUrl" :alt="product.title" loading="lazy" @load="markImageLoaded" @error="hideBrokenImage"></span><span class="product-content"><strong>{{ locale === 'mg' ? product.titleMg : product.title }}</strong><small>¥ {{ product.priceCny }} · {{ product.sourcePlatform }}</small><small v-if="!product.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</small><span v-if="product.isDemo" class="stars">★ {{ product.rating }} <i>({{ product.reviews }})</i></span></span></button><button v-if="!product.isDemo" type="button" class="fav-btn" :class="{ on: isFav(product) }" :aria-pressed="isFav(product)" aria-label="Favori" @click.stop="toggleFav(product)">{{ isFav(product) ? '♥' : '♡' }}</button></div></div>
          <p v-else class="empty-products">{{ locale === 'mg' ? 'Tsy misy vokatra hita ao amin’ity fivarotana ity.' : 'Aucun produit trouvé dans cette boutique.' }}</p>
          <button v-if="!shopBusy && !shopError && shopHasNext" type="button" class="primary-button shop-more" :disabled="shopMoreBusy" @click="loadShop(true)"><span v-if="shopMoreBusy" class="spinner" aria-hidden="true"></span>{{ shopMoreBusy ? (locale === 'mg' ? 'Eo am-pamakiana…' : 'Chargement…') : copy.loadMore }}</button>
          <p v-if="!shopBusy && shopItems.length && !shopHasNext && shopTotal > 20" class="shop-end">{{ locale === 'mg' ? `Vokatra ${shopItems.length} voaseho` : `${shopItems.length} produits affichés` }}</p>
        </section>
      </template>
      <template v-else-if="screen === 'estimate' && selectedProduct">
        <section class="estimate-page"><article class="estimate-product"><span class="estimate-thumb" :class="`tone-${selectedProduct.color}`">{{ selectedProduct.icon }}</span><div><strong>{{ locale === 'mg' ? selectedProduct.titleMg : selectedProduct.title }}</strong><small>{{ selectedProduct.variants[selectedColor] || selectedProduct.category }} · {{ copy.qty }}: 1</small><small>¥ {{ selectedProduct.priceCny }}</small></div></article>
          <div v-if="selectedProduct.isDemo && demoQuote" class="estimate-lines"><h2>{{ copy.exampleQuote }}</h2><div><span>{{ copy.productPrice }}</span><strong>{{ demoQuote[0] }} Ar</strong></div><div><span>{{ copy.chinaShipping }}</span><strong>{{ demoQuote[1] }} Ar</strong></div><div><span>{{ copy.serviceFee }}</span><strong>{{ demoQuote[2] }} Ar</strong></div><div><span>{{ copy.intlShipping }}</span><strong>{{ demoQuote[3] }} Ar</strong></div><div class="estimate-total"><span>{{ copy.total }}</span><strong>≈ {{ demoQuote[4] }} Ar</strong></div><p class="estimate-warning">ⓘ {{ copy.nonbinding }}</p><button class="primary-button" disabled>{{ copy.continue }}</button></div>
          <div v-else class="feature-unavailable"><span>▤</span><h2>{{ copy.estimate }}</h2><p>{{ locale === 'mg' ? 'Hiseho eto ny tombam-bidy rehefa ampidirina ny serivisy Pricing API.' : 'Le détail apparaîtra ici lorsque le service de tarification sera connecté.' }}</p></div>
        </section>
      </template>
    </main>

    <nav v-if="screen === 'main'" class="bottom-nav" aria-label="Navigation principale">
      <button :class="{ active: tab === 'home' }" @click="openTab('home')"><span>⌂</span><small>{{ copy.home }}</small></button>
      <button :class="{ active: tab === 'search' }" @click="openTab('search')"><span>⌕</span><small>{{ copy.searchTab }}</small></button>
      <button :class="{ active: tab === 'saved' }" @click="openTab('saved')"><span>▦</span><small>{{ copy.saved }}</small></button>
      <button :class="{ active: tab === 'orders' }" @click="openTab('orders')"><span>⬡</span><small>{{ copy.orders }}</small></button>
      <button :class="{ active: tab === 'account' }" @click="openTab('account')"><span>♙</span><small>{{ copy.account }}</small></button>
    </nav>
    <div v-else-if="screen === 'product'" class="bottom-action"><div><small>{{ copy.sourcePrice }}</small><strong>¥ {{ currentProductPrice }}</strong></div><button v-if="canAddToCart" class="primary-button add-cart-button" :disabled="currentSkuVariant?.stock === 0" @click="addToCart"><span aria-hidden="true">🛒</span>{{ locale === 'mg' ? 'Ampidiro ao anaty harona' : 'Ajouter au panier' }}</button><button v-else class="primary-button" @click="screen = 'estimate'">{{ copy.calculate }} <span>→</span></button></div>
    <div v-else-if="screen === 'cart' && cart.lines.value.length" class="bottom-action cart-bottom"><div><small>{{ locale === 'mg' ? 'Totaliny (tombana)' : 'Sous-total indicatif' }}</small><strong>¥ {{ formatCny(cartSubtotal) }}</strong></div><button class="primary-button" disabled>{{ locale === 'mg' ? 'Hanafatra · tsy ho ela' : 'Commander · bientôt' }}</button></div>
    <div v-else-if="screen === 'estimate'" class="bottom-action estimate-bottom"><span class="demo-footer-note">{{ copy.nonbinding }}</span><button class="primary-button" @click="goBack">{{ copy.back }}</button></div>
    <Transition name="toast"><div v-if="toast" class="toast-message" role="status">{{ toast }}</div></Transition>
  </div>
</template>
