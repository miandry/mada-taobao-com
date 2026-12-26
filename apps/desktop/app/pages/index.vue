<script setup lang="ts">
type Locale = 'fr' | 'mg';
type Product = {
  id: string;
  sku: string;
  title: string;
  description?: string | null;
  sourcePlatform: string;
  priceCny: string;
  availability: string;
  image?: { storageUrl: string; altText?: string | null } | null;
};
type CatalogResponse = {
  success: boolean;
  unavailable?: boolean;
  data?: { items: Product[]; pagination: { total: number } };
};

const locale = useState<Locale>('mada-locale', () => 'fr');
const searchState = useProductSearch(locale);
const { channel: marketplace, mode: searchMode, q: search, sort, priceMin, priceMax, imagePreview, imageName, imageBusy, total: resultTotal, busy: remoteBusy, error: remoteError, searched } = searchState;
const imageInput = ref<HTMLInputElement | null>(null);
const dragActive = ref(false);
const remoteProducts = computed<Array<Product & { remoteImage?: string }> | null>(() => searchState.items.value === null ? null : searchState.items.value.map(mapSearchItem));
const selectedRemoteProduct = ref<any>(null);
const remoteDetailBusy = ref(false);
const cart = useCart();
const cartToast = ref('');
const remoteVariantIndex = ref(0);
const remoteQuantity = ref(1);
const remoteVariants = computed<any[]>(() => (selectedRemoteProduct.value?.variants || []).filter((variant: any) => variant?.sku_id));
const remoteVariant = computed(() => remoteVariants.value[remoteVariantIndex.value]);
const remoteMinQuantity = computed(() => Math.max(1, Math.min(999, Number(selectedRemoteProduct.value?.min_order_quantity) || 1)));
const remoteUnitPrice = computed(() => remoteVariant.value?.price?.promotion_amount ?? remoteVariant.value?.price?.display_amount ?? selectedRemoteProduct.value?.priceCny);
let cartToastTimer: ReturnType<typeof setTimeout> | undefined;
function showCartToast(message: string) {
  cartToast.value = message;
  clearTimeout(cartToastTimer);
  cartToastTimer = setTimeout(() => { cartToast.value = ''; }, 3000);
}
function addRemoteToCart() {
  const product = selectedRemoteProduct.value;
  if (!product?.id) return;
  const variant = remoteVariant.value;
  const ok = cart.add({
    platform: product.channel === '1688' || product.sourcePlatform === 'ALIBABA_1688' ? '1688' : 'taobao',
    externalProductId: String(product.id),
    skuId: variant?.sku_id ? String(variant.sku_id) : undefined,
    skuLabel: variant ? variantLabel(variant) : undefined,
    title: product.title,
    image: (variant?.image && proxyProductImage(variant.image)) || product.images?.[0],
    unitPriceCny: remoteUnitPrice.value,
    quantity: remoteQuantity.value,
    minOrder: remoteMinQuantity.value > 1 ? remoteMinQuantity.value : undefined,
    sourceUrl: product.source_url,
  });
  showCartToast(ok
    ? (locale.value === 'fr' ? `Ajouté au panier (${remoteQuantity.value})` : `Tafiditra ao anaty harona (${remoteQuantity.value})`)
    : (locale.value === 'fr' ? 'Impossible d’ajouter : prix indisponible ou panier plein (50 articles maximum).' : 'Tsy azo ampidirina: tsy misy vidiny na feno ny harona (50 entana farafahabetsany).'));
}
watch(() => selectedRemoteProduct.value?.id, () => { remoteQuantity.value = remoteMinQuantity.value; });
watch(remoteVariants, (variants) => { remoteVariantIndex.value = Math.max(0, variants.findIndex((variant: any) => variant.stock !== 0)); });
watch(remoteMinQuantity, (min) => { if (remoteQuantity.value < min) remoteQuantity.value = min; });

type ShipEst = { weightKg: number; volumeM3: number; confidence?: 'MEASURED' | 'ESTIMATED'; sea: { costMga: number; daysMin: number; daysMax: number }; air: { costMga: number; daysMin: number; daysMax: number } };
const transportMode = ref<'SEA' | 'AIR'>('SEA');
const shipEstimate = ref<ShipEst | null>(null);
const shipBusy = ref(false);
function variantShipping(variant: any): { weightKg?: number; volumeM3?: number } {
  const s = variant?.shipping || selectedRemoteProduct.value?.shipping;
  if (!s) return {};
  const w = Number(s.weight_kg) > 0 ? Number(s.weight_kg) : Number(s.ai_weight_kg) > 0 ? Number(s.ai_weight_kg) : 0;
  const l = Number(s.length_cm), wd = Number(s.width_cm), h = Number(s.height_cm);
  const v = l > 0 && wd > 0 && h > 0 ? (l * wd * h) / 1_000_000 : 0;
  return { weightKg: w > 0 ? w : undefined, volumeM3: v > 0 ? Number(v.toFixed(5)) : undefined };
}
let shipTimer: ReturnType<typeof setTimeout> | undefined;
async function loadShipEstimate() {
  const product = selectedRemoteProduct.value;
  if (!product?.id) { shipEstimate.value = null; return; }
  shipBusy.value = true;
  try {
    const sh = variantShipping(remoteVariant.value);
    const r = await $fetch<{ data: ShipEst }>('/api/shipping/estimate', { method: 'POST', body: { items: [{ quantity: remoteQuantity.value, weightKg: sh.weightKg, volumeM3: sh.volumeM3, title: product.title }] } });
    shipEstimate.value = r.data;
  } catch { shipEstimate.value = null; } finally { shipBusy.value = false; }
}
watch([() => selectedRemoteProduct.value?.id, remoteVariantIndex, remoteQuantity], () => {
  clearTimeout(shipTimer);
  shipTimer = setTimeout(loadShipEstimate, 350);
});
const mgaText = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n);
const shipCostMga = computed(() => shipEstimate.value ? Number(transportMode.value === 'SEA' ? shipEstimate.value.sea.costMga : shipEstimate.value.air.costMga) : 0);
const productsMgaNum = computed(() => rmbToMga.value ? Math.round((toCents(remoteUnitPrice.value) ?? 0) * remoteQuantity.value * rmbToMga.value / 100) : 0);
const remoteImageIndex = ref(0);
const remoteVideoIndex = ref<number | null>(null);
const remoteVideoFailed = ref(false);
const remoteVideo = computed(() => remoteVideoIndex.value === null ? null : selectedRemoteProduct.value?.videoUrls?.[remoteVideoIndex.value] ?? null);
function showRemoteVideo(index: number) { remoteVideoIndex.value = index; remoteVideoFailed.value = false; }
function showRemoteImage(index: number) { remoteVideoIndex.value = null; remoteImageIndex.value = index; }
watch(selectedRemoteProduct, (product, previous) => { if (!product || product.id !== previous?.id) remoteVideoIndex.value = null; });
const catalogQuery = computed(() => ({ locale: locale.value, search: (searchMode.value === 'keyword' && search.value.trim()) || undefined }));
const { data: catalog, pending, error } = await useFetch<CatalogResponse>('/api/catalog', {
  query: catalogQuery,
  watch: [catalogQuery],
});
const { data: exchangeRateResponse } = await useFetch<{ data?: { effectiveRate?: string } | null }>('/api/exchange-rate', { default: () => ({ data: null }) });
const rmbToMga = computed(() => Number(exchangeRateResponse.value?.data?.effectiveRate) || null);

const copy = computed(() => locale.value === 'fr' ? {
  skip: 'Aller au contenu', navCatalog: 'Catalogue', navHow: 'Fonctionnement', navWhy: 'Pourquoi nous', signIn: 'Devis',
  eyebrow: 'La Chine devient plus proche', heroA: 'Achetez en Chine.', heroB: 'Payez en Ariary.',
  heroText: 'Taobao et 1688, livrés à Madagascar avec un devis en Ariary.',
  primaryCta: 'Découvrir le catalogue', secondaryCta: 'Comment ça marche', promise: 'Un achat accompagné, sans zones d’ombre.',
  statOne: 'Sources', statTwo: 'Langues', statThree: 'Suivi', statOneValue: 'Taobao · 1688', statTwoValue: 'FR · MG', statThreeValue: 'Étape par étape',
  sourcesLabel: 'Vos boutiques préférées', sourcesTitle: 'La sélection chinoise, en toute confiance.',
  sourceIntro: 'Des articles venus des boutiques chinoises.',
  searchPlaceholder: 'Rechercher un produit…', searchLabel: 'Rechercher dans le catalogue', catalogAll: 'Voir tout',
  loading: 'Chargement du catalogue…', emptyTitle: 'Le catalogue se prépare.', emptyText: 'Les premiers articles arrivent bientôt.',
  unavailable: 'Le catalogue est momentanément indisponible. Réessayez dans un instant.', catalogNote: 'Prix fournisseur en CNY. Frais et transport dans votre devis en Ariary.',
  priceFrom: 'Prix fournisseur', howEyebrow: 'Simple, du début à la fin', howTitle: 'De votre recherche à votre porte.',
  howIntro: 'Trois étapes, un seul interlocuteur.',
  stepOneTitle: 'Choisissez', stepOneText: 'Trouvez l’article sur Taobao ou 1688.',
  stepTwoTitle: 'Validez votre devis', stepTwoText: 'Un prix détaillé en Ariary, avant de payer.',
  stepThreeTitle: 'Suivez votre colis', stepThreeText: 'De l’entrepôt en Chine jusqu’à Madagascar.',
  trustEyebrow: 'Une relation claire', trustTitle: 'Vous savez où en est votre commande.',
  trustOne: 'Devis en Ariary', trustOneText: 'Le montant, avant de confirmer.', trustTwo: 'Contrôle en Chine', trustTwoText: 'Colis vérifié à l’entrepôt.', trustThree: 'Suivi transparent', trustThreeText: 'Chaque étape vous est notifiée.',
  ctaTitle: 'Prêt à trouver votre prochain article ?', ctaText: 'Il est peut-être déjà sur Taobao.', ctaButton: 'Parcourir le catalogue',
  footerLine: 'Achetez en Chine. Payez en Ariary.', footerServices: 'Achat accompagné · Entrepôt en Chine · Livraison à Madagascar',
  productCny: 'CNY',
} : {
  skip: 'Hankany amin’ny votoaty', navCatalog: 'Katalaogy', navHow: 'Fomba fiasa', navWhy: 'Nahoana izahay', signIn: 'Tombam-bidy',
  eyebrow: 'Manakaiky kokoa i Shina', heroA: 'Mividiana any Shina.', heroB: 'Mandoava Ariary.',
  heroText: 'Taobao sy 1688, aterina aty Madagasikara, vidiny amin’ny Ariary.',
  primaryCta: 'Hijery ny katalaogy', secondaryCta: 'Fomba fiasa', promise: 'Fividianana miaraka amin’ny fanazavana mazava.',
  statOne: 'Loharano', statTwo: 'Fiteny', statThree: 'Fanaraha-maso', statOneValue: 'Taobao · 1688', statTwoValue: 'FR · MG', statThreeValue: 'Dingana tsirairay',
  sourcesLabel: 'Ireo fivarotana tianao', sourcesTitle: 'Entana avy any Shina, amin’ny fitokisana.',
  sourceIntro: 'Entana avy amin’ny fivarotana sinoa.',
  searchPlaceholder: 'Hitady vokatra…', searchLabel: 'Hitady ao amin’ny katalaogy', catalogAll: 'Hijery rehetra',
  loading: 'Eo am-pamakiana ny katalaogy…', emptyTitle: 'Eo am-panomanana ny katalaogy.', emptyText: 'Ho avy tsy ho ela ny vokatra voalohany.',
  unavailable: 'Tsy azo jerena vetivety ny katalaogy. Andramo indray afaka kelikely.', catalogNote: 'Vidin’ny mpamatsy amin’ny CNY. Sarany sy fitaterana ao amin’ny tombam-bidy Ariary.',
  priceFrom: 'Vidin’ny mpamatsy', howEyebrow: 'Tsotra hatrany am-piandohana', howTitle: 'Avy amin’ny fikarohana ka hatrany am-baravaranao.',
  howIntro: 'Dingana telo, mpiara-miasa iray.',
  stepOneTitle: 'Misafidiana', stepOneText: 'Tadiavo ao amin’ny Taobao na 1688.',
  stepTwoTitle: 'Hamafiso ny tombam-bidy', stepTwoText: 'Vidiny amin’ny Ariary, alohan’ny handoavana.',
  stepThreeTitle: 'Araho ny entanao', stepThreeText: 'Avy any Shina ka hatrany Madagasikara.',
  trustEyebrow: 'Fifandraisana mazava', trustTitle: 'Fantatrao foana ny toetry ny kaomandinao.',
  trustOne: 'Tombam-bidy Ariary', trustOneText: 'Fantatrao ny vola aloha.', trustTwo: 'Fanaraha-maso any Shina', trustTwoText: 'Zahana any amin’ny trano fanatobiana.', trustThree: 'Fanaraha-maso mazava', trustThreeText: 'Ampahafantarina isaky ny dingana.',
  ctaTitle: 'Vonona hitady ny entana manaraka ?', ctaText: 'Mety efa ao amin’ny Taobao izy.', ctaButton: 'Hijery ny katalaogy',
  footerLine: 'Mividiana any Shina. Mandoava Ariary.', footerServices: 'Fividianana miaraka · Trano fanatobiana any Shina · Fanaterana eto Madagasikara',
  productCny: 'CNY',
});

const products = computed(() => remoteProducts.value ?? catalog.value?.data?.items ?? []);
const productCount = computed(() => catalog.value?.data?.pagination?.total ?? 0);
const formatter = computed(() => new Intl.NumberFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 2 }));
function formatMgaPrice(value: string | number | undefined) {
  const amount = Number(value);
  if (!rmbToMga.value || !Number.isFinite(amount) || amount <= 0) return '';
  return new Intl.NumberFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 0 }).format(amount * rmbToMga.value);
}

function setLocale(value: Locale) {
  locale.value = value;
  if (import.meta.client) localStorage.setItem('mada-locale', value);
  if (import.meta.client) document.documentElement.lang = value;
}

function sourceLabel(platform: string) {
  if (platform === 'ALIBABA_1688') return '1688';
  return platform === 'TMALL' ? 'Tmall' : platform === 'TAOBAO' ? 'Taobao' : platform;
}

function proxyProductImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  let source = value.trim();
  if (source.startsWith('//')) source = `https:${source}`;
  else if (source.startsWith('http://')) source = `https://${source.slice(7)}`;
  return `/api/products/image?url=${encodeURIComponent(source)}`;
}

const searchModes = computed(() => [
  { id: 'keyword' as const, icon: '⌕', label: locale.value === 'fr' ? 'Mots-clés' : 'Teny' },
  { id: 'image' as const, icon: '▧', label: locale.value === 'fr' ? 'Image' : 'Sary' },
  { id: 'imageUrl' as const, icon: '⧉', label: locale.value === 'fr' ? 'URL d’image' : 'URL sary' },
  { id: 'link' as const, icon: '↗', label: locale.value === 'fr' ? 'Lien produit' : 'Rohy' },
]);
const searchPlaceholder = computed(() => {
  const fr = locale.value === 'fr';
  if (searchMode.value === 'image') return fr ? 'Mot-clé facultatif pour affiner la recherche par image…' : 'Teny fanampiny hanatsarana ny fikarohana amin’ny sary (tsy voatery)…';
  if (searchMode.value === 'imageUrl') return fr ? 'Collez l’adresse d’une image (https://…) pour trouver des produits similaires' : 'Apetaho ny adiresin’ny sary (https://…) hitadiavana vokatra mitovy';
  if (searchMode.value === 'link') return fr ? 'Collez un lien produit Taobao, Tmall ou 1688…' : 'Apetaho rohy vokatra Taobao, Tmall na 1688…';
  return placeholderExamples.value[placeholderIndex.value % placeholderExamples.value.length]!;
});
// Example queries that rotate in the empty search field (paused while typing or focused, off with reduced motion).
const placeholderExamples = computed(() => locale.value === 'fr'
  ? ['Que cherchez-vous ? ex. sac à dos imperméable…', 'ex. écouteurs Bluetooth…', 'ex. robe d’été…', 'ex. lampe LED de bureau…']
  : ['Inona no tadiavinao? oh. kitapo tsy tantera-drano…', 'oh. finday…' /* MG: à relire */, 'oh. akanjo fahavaratra…', 'oh. jiro LED latabatra…']);
const placeholderIndex = ref(0);
const searchFocused = ref(false);
const searchHovered = ref(false);
let placeholderTimer: ReturnType<typeof setInterval> | undefined;
let revealObserver: IntersectionObserver | undefined;
const headerScrolled = ref(false);
function onHomeScroll() { headerScrolled.value = window.scrollY > 12; }
function startHomeMotion() {
  onHomeScroll();
  window.addEventListener('scroll', onHomeScroll, { passive: true });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) placeholderTimer = setInterval(() => {
    if (!searchFocused.value && !searchHovered.value && !search.value && searchMode.value === 'keyword' && !document.hidden) placeholderIndex.value += 1;
  }, 4000);
  if (reduced || !('IntersectionObserver' in window)) return;
  const targets = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) { entry.target.classList.add('is-revealed'); revealObserver?.unobserve(entry.target); }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  for (const target of targets) {
    // Only hide what is below the fold, so nothing visible ever blinks out.
    if (target.getBoundingClientRect().top > window.innerHeight) { target.classList.add('reveal-pending'); revealObserver.observe(target); }
  }
}
onBeforeUnmount(() => { clearInterval(placeholderTimer); revealObserver?.disconnect(); window.removeEventListener('scroll', onHomeScroll); });
const searchSuggestions = computed(() => locale.value === 'fr'
  ? ['écouteurs sans fil', 'sac à main', 'baskets']
  : ['finday', 'kitapo', 'kiraro']); // MG: à relire
const resultHeading = computed(() => {
  const fr = locale.value === 'fr';
  const done = searched.value;
  if (!done) return '';
  if (done.mode === 'image' || done.mode === 'imageUrl') return fr ? 'Résultats de la recherche par image' : 'Valin’ny fikarohana amin’ny sary';
  return fr ? `Résultats pour « ${done.q} »` : `Valiny ho an’ny « ${done.q} »`;
});
const resultSubheading = computed(() => {
  const done = searched.value;
  if (!done || done.mode === 'link') return '';
  const fr = locale.value === 'fr';
  const source = done.channel === '1688' ? '1688' : 'Taobao';
  const count = new Intl.NumberFormat(fr ? 'fr-FR' : 'mg-MG').format(resultTotal.value);
  const kind = done.mode === 'keyword' ? (fr ? 'Produits sur' : 'Vokatra ao amin’ny') : (fr ? 'Produits similaires sur' : 'Vokatra mitovy ao amin’ny');
  return `${kind} ${source} · ${count} ${fr ? (resultTotal.value > 1 ? 'résultats' : 'résultat') : 'valiny'}`;
});

function mapSearchItem(item: any): Product & { remoteImage?: string } {
  const imageValue = item.image || item.image_url || item.images?.[0];
  const image = typeof imageValue === 'string' ? imageValue : imageValue?.url || imageValue?.main || imageValue?.image_url;
  const platform = item.channel === '1688' || (!item.channel && searched.value?.channel === '1688') ? 'ALIBABA_1688' : 'TAOBAO';
  return {
    id: String(item.id || item.source_product_id || ''), sku: String(item.source_product_id || item.id || ''),
    title: item.title?.translated || item.title?.original || item.title || item.source_product_id || (locale.value === 'fr' ? 'Produit' : 'Vokatra'),
    sourcePlatform: platform, priceCny: String(item.price?.promotion_amount ?? item.price?.display_amount ?? item.price?.original_amount ?? item.price?.amount ?? 0),
    availability: 'UNKNOWN', remoteImage: proxyProductImage(image),
  };
}

// Supplier descriptions are HTML with hidden blocks of JSON and image maps: keep readable text only.
function plainDescription(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const text = raw
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<([a-z0-9]+)[^>]*display\s*:\s*none[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\{[^{}]*"[^{}]*\}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length < 3 || /^[{[]/.test(text)) return '';
  return text.slice(0, 2000);
}

function mapDetail(item: any, fallback?: Partial<Product>) {
  const images = (Array.isArray(item.images) ? item.images.map((image: any) => typeof image === 'string' ? image : image?.url).filter(Boolean) : []);
  if (item.image) images.unshift(item.image);
  return {
    ...item,
    title: item.title?.translated || item.title?.original || item.title || fallback?.title || (locale.value === 'fr' ? 'Produit' : 'Vokatra'),
    description: plainDescription(typeof item.description === 'string' ? item.description : item.description?.translated || item.description?.original || ''),
    priceCny: Number(item.price?.promotion_amount ?? item.price?.display_amount ?? item.price?.original_amount ?? fallback?.priceCny ?? 0),
    images: [...new Set(images.map(proxyProductImage).filter(Boolean))],
    titleOriginal: item.title?.original, sellerName: item.seller?.name, shopUrl: item.seller?.shop_url, videoUrls: productVideoUrls(item.videos),
    variants: Array.isArray(item.variants) ? item.variants : [], attributes: Array.isArray(item.attributes) ? item.attributes : [],
  };
}

async function scrollToResults() {
  await nextTick();
  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
}

async function searchMarketplace() {
  if (searchMode.value === 'image' && !imagePreview.value) { imageInput.value?.click(); return; }
  selectedRemoteProduct.value = null;
  await searchState.submit();
  await scrollToResults();
}

function selectSearchMode(mode: 'keyword' | 'image' | 'imageUrl' | 'link') {
  searchState.setMode(mode);
  if (mode === 'image' && !imagePreview.value) imageInput.value?.click();
}

async function chooseImage(event: Event) {
  const input = event.target as HTMLInputElement;
  await searchState.setImageFile(input.files?.[0]);
  input.value = '';
}

async function dropImage(event: DragEvent) {
  dragActive.value = false;
  const file = [...(event.dataTransfer?.files ?? [])].find((entry) => entry.type.startsWith('image/'));
  if (file) { await searchState.setImageFile(file); return; }
  const url = event.dataTransfer?.getData('text/uri-list') || event.dataTransfer?.getData('text/plain');
  if (url && /^https:\/\//i.test(url.trim())) { searchState.setMode('imageUrl'); search.value = url.trim(); }
}

function runSuggestion(term: string) {
  searchState.setMode('keyword');
  search.value = term;
  void searchMarketplace();
}

function setSort(value: '' | 'PRICE_ASC' | 'PRICE_DESC') {
  if (sort.value === value) return;
  sort.value = value;
  void searchState.applyFilters();
}

function resetSearch() {
  searchState.clearResults();
  searchState.clearImage();
  search.value = '';
  sort.value = '';
  priceMin.value = '';
  priceMax.value = '';
  selectedRemoteProduct.value = null;
  void navigateTo({ query: {}, hash: '#search' }, { replace: true });
}

watch(searchState.detail, (item) => {
  if (!item) return;
  selectedRemoteProduct.value = mapDetail(item);
  remoteImageIndex.value = 0;
});

async function openRemoteProduct(product: Product & { remoteImage?: string }) {
  selectedRemoteProduct.value = { ...product, images: product.remoteImage ? [product.remoteImage] : [] };
  remoteImageIndex.value = 0;
  remoteDetailBusy.value = true;
  try {
    const result = await $fetch<{ product?: any }>('/api/products/detail', { method: 'POST', body: { channel: product.sourcePlatform === 'ALIBABA_1688' ? '1688' : 'taobao', id: product.id, language: locale.value } });
    const item = result.product ?? result;
    selectedRemoteProduct.value = mapDetail(item, product);
  } catch (error: any) {
    remoteError.value = productErrorMessage(error, locale.value);
  } finally { remoteDetailBusy.value = false; }
}

const shop = ref<{ sellerId: string; name: string; items: Array<Product & { remoteImage?: string }>; total: number; busy: boolean; moreBusy: boolean; moreError: string; page: number; hasNext: boolean; error: string; sort: '' | 'PRICE_ASC' | 'PRICE_DESC' } | null>(null);
const shopPrice = (product: any) => Number(String(product.priceCny).replace(/\s/g, '').replace(',', '.')) || 0;

const canOpenShop = computed(() => selectedRemoteProduct.value?.channel === '1688' && Boolean(selectedRemoteProduct.value?.seller?.id));

async function loadShop(more = false) {
  const current = shop.value;
  if (!current || current.moreBusy) return;
  const page = more ? current.page + 1 : 1;
  if (more) current.moreBusy = true; else current.busy = true;
  current.error = '';
  current.moreError = '';
  try {
    const result = await $fetch<{ items?: any[]; total?: number; has_next?: boolean }>('/api/products/shop-items', { method: 'POST', body: { channel: '1688', seller_id: current.sellerId, sort: current.sort || undefined, page, language: locale.value } });
    const items = (result.items ?? []).map(mapSearchItem);
    const seen = new Set(more ? current.items.map((item) => item.id) : []);
    let merged = more ? [...current.items, ...items.filter((item) => !seen.has(item.id))] : items;
    if (more && current.sort) merged = [...merged].sort((a, b) => (shopPrice(a) - shopPrice(b)) * (current.sort === 'PRICE_ASC' ? 1 : -1));
    current.items = merged;
    current.page = page;
    current.total = result.total ?? current.items.length;
    current.hasNext = page < 10 && items.length > 0 && (result.has_next ?? current.items.length < current.total);
  } catch {
    if (more) { current.moreError = locale.value === 'fr' ? 'Impossible de charger plus de produits. Réessayez.' : 'Tsy voaray ny vokatra fanampiny. Andramo indray.'; return; }
    current.items = [];
    current.error = locale.value === 'fr' ? 'Les produits de la boutique ne sont pas disponibles pour le moment.' : 'Tsy azo jerena aloha ny vokatry ny fivarotana.';
  } finally { current.busy = false; current.moreBusy = false; }
}

async function openShop() {
  const seller = selectedRemoteProduct.value?.seller;
  if (!seller?.id) return;
  if (shop.value?.sellerId !== String(seller.id)) {
    shop.value = { sellerId: String(seller.id), name: seller.name || '', items: [], total: 0, busy: false, moreBusy: false, moreError: '', page: 1, hasNext: false, error: '', sort: '' };
    void loadShop();
  }
  await nextTick();
  document.getElementById('shop-items')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setShopSort(value: '' | 'PRICE_ASC' | 'PRICE_DESC') {
  if (!shop.value || shop.value.sort === value) return;
  shop.value.sort = value;
  void loadShop();
}

function openShopProduct(product: Product & { remoteImage?: string }) {
  void openRemoteProduct(product);
  document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
}

function hideBrokenImage(event: Event) {
  const image = event.target as HTMLImageElement;
  image.style.display = 'none';
  image.parentElement?.classList.remove('image-loaded');
}

function markImageLoaded(event: Event) {
  (event.target as HTMLImageElement).parentElement?.classList.add('image-loaded');
}

function variantLabel(variant: any) {
  return (variant.attributes || []).map((attribute: any) => attribute.value || attribute.original_value).filter(Boolean).join(' · ') || variant.sku_id;
}

const fav = useFavorites();
const route = useRoute();
onMounted(async () => {
  cart.load();
  useDesktopAuth().restore(locale.value).then(() => fav.load()).catch(() => {});
  const openQ = String(route.query.open || '');
  if (openQ.includes(':')) {
    const [ch, id] = openQ.split(':');
    void openRemoteProduct({ id, sku: id, title: '', priceCny: '0', sourcePlatform: ch === '1688' ? 'ALIBABA_1688' : 'TAOBAO' } as any);
  }
  startHomeMotion();
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
  await searchState.restoreFromQuery();
  if (searched.value || remoteError.value) await scrollToResults();
});

useSeoMeta({
  title: () => locale.value === 'fr' ? 'MadaTaobao — Achetez en Chine, payez en Ariary' : 'MadaTaobao — Mividiana any Shina, mandoava Ariary',
  description: () => copy.value.heroText,
});
</script>

<template>
  <a class="skip-link" href="#main">{{ copy.skip }}</a>
  <div class="site-shell">
    <header class="site-header" :class="{ 'is-scrolled': headerScrolled }">
      <div class="header-inner page-width">
        <NuxtLink class="brand" to="/" aria-label="MadaTaobao accueil">
          <span class="brand-mark"><span></span><span></span><span></span></span>
          <span class="brand-word">mada<span>taobao</span></span>
        </NuxtLink>
        <nav class="main-nav" :aria-label="locale === 'fr' ? 'Navigation principale' : 'Fikarohana lehibe'">
          <a href="#catalog">{{ copy.navCatalog }}</a>
          <a href="#how-it-works">{{ copy.navHow }}</a>
          <a href="#why-us">{{ copy.navWhy }}</a>
          <NuxtLink to="/produits">{{ locale === 'fr' ? 'Produits' : 'Entana' }}</NuxtLink>
          <NuxtLink to="/favoris">{{ locale === 'fr' ? 'Favoris' : 'Tiana' }}</NuxtLink>
        </nav>
        <div class="header-actions">
          <div class="language-switch" role="group" :aria-label="locale === 'fr' ? 'Choisir la langue' : 'Hisafidy fiteny'">
            <button type="button" :class="{ active: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
          </div>
          <HeaderAccount :locale="locale" />
          <NuxtLink class="cart-link" to="/panier" :aria-label="locale === 'fr' ? `Panier, ${cart.count.value} article(s)` : `Harona, entana ${cart.count.value}`"><svg class="cart-link-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /><path d="M9 10V7a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg><span class="cart-link-label">{{ locale === 'fr' ? 'Panier' : 'Harona' }}</span><b v-if="cart.count.value" class="cart-badge">{{ cart.count.value > 99 ? '99+' : cart.count.value }}</b></NuxtLink>
          <a class="button button-small button-primary" href="#catalog">{{ copy.signIn }} <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </header>

    <main id="main">
      <section class="hero-section">
        <div class="hero-grid page-width">
          <div class="hero-copy">
            <h1>{{ copy.heroA }}<br><span>{{ copy.heroB }}</span></h1>
            <p class="hero-description">{{ copy.heroText }}</p>

            <form id="search" class="hero-product-search" :class="{ 'is-dragging': dragActive }" @submit.prevent="searchMarketplace" @dragenter.prevent="dragActive = true" @dragover.prevent="dragActive = true" @dragleave.self="dragActive = false" @drop.prevent="dropImage">
              <div class="segmented hero-marketplaces" role="tablist" :aria-label="locale === 'fr' ? 'Site fournisseur' : 'Tsena'">
                <button type="button" role="tab" :class="{ active: marketplace === '1688' }" :aria-selected="marketplace === '1688'" @click="searchState.setChannel('1688')">1688</button>
                <button type="button" role="tab" :class="{ active: marketplace === 'taobao' }" :aria-selected="marketplace === 'taobao'" @click="searchState.setChannel('taobao')">Taobao</button>
              </div>
              <div class="search-box-panel">
                <textarea v-model="search" class="search-textarea" rows="2" :maxlength="searchMode === 'imageUrl' || searchMode === 'link' ? 2048 : 120" :aria-label="copy.searchLabel" :placeholder="searchPlaceholder" @keydown.enter.exact.prevent="searchMarketplace" @paste="searchState.handlePaste" @focus="searchFocused = true" @blur="searchFocused = false" @mouseenter="searchHovered = true" @mouseleave="searchHovered = false"></textarea>
                <div v-if="searchMode === 'image'" class="search-image-row">
                  <div v-if="imagePreview" class="search-thumb">
                    <img :src="imagePreview" :alt="imageName || (locale === 'fr' ? 'Image choisie' : 'Sary voafidy')">
                    <button type="button" class="search-thumb-remove" :aria-label="locale === 'fr' ? 'Retirer l’image' : 'Esorina ny sary'" @click="searchState.clearImage()">×</button>
                  </div>
                  <button v-else type="button" class="search-dropzone" :disabled="imageBusy" @click="imageInput?.click()">
                    <span aria-hidden="true">▧</span>
                    <span><strong>{{ imageBusy ? (locale === 'fr' ? 'Préparation de l’image…' : 'Eo am-panomanana ny sary…') : (locale === 'fr' ? 'Choisissez, glissez ou collez une image' : 'Misafidiana, atsofohy na apetaho sary') }}</strong><small>{{ locale === 'fr' ? 'JPEG, PNG ou WebP · réduite automatiquement à moins de 4 Mo' : 'JPEG, PNG na WebP · ahena ho latsaky ny 4 MB ho azy' }}</small></span>
                  </button>
                  <button v-if="imagePreview" type="button" class="search-change-image" @click="imageInput?.click()">{{ locale === 'fr' ? 'Changer d’image' : 'Hanova sary' }}</button>
                </div>
                <div class="search-panel-footer">
                  <div class="search-mode-row" role="group" :aria-label="locale === 'fr' ? 'Type de recherche' : 'Karazana fikarohana'">
                    <button v-for="option in searchModes" :key="option.id" type="button" :class="{ active: searchMode === option.id }" :aria-pressed="searchMode === option.id" @click="selectSearchMode(option.id)"><span aria-hidden="true">{{ option.icon }}</span>{{ option.label }}</button>
                  </div>
                  <button class="hero-search-submit" type="submit" :disabled="remoteBusy || imageBusy">
                    <span v-if="remoteBusy" class="loading-orbit loading-orbit-dark" aria-hidden="true"></span>
                    {{ remoteBusy ? (locale === 'fr' ? 'Recherche…' : 'Mitady…') : (locale === 'fr' ? 'Rechercher' : 'Hitady') }}
                  </button>
                </div>
              </div>
              <p v-if="dragActive" class="search-drop-hint" aria-hidden="true">{{ locale === 'fr' ? 'Déposez l’image pour lancer une recherche visuelle' : 'Avelao eto ny sary hitadiavana' }}</p>
            </form>
            <div v-if="searchMode === 'keyword'" class="search-suggestions" :aria-label="locale === 'fr' ? 'Suggestions' : 'Soso-kevitra'">
              <button v-for="term in searchSuggestions" :key="term" type="button" @click="runSuggestion(term)">{{ term }}</button>
            </div>

            <div class="hero-buttons">
              <a class="button button-outline" href="#catalog">{{ copy.primaryCta }} <span aria-hidden="true">↗</span></a>
            </div>
          </div>

          <div class="hero-art" aria-hidden="true">
            <div class="art-panel">
              <div class="art-halo"></div>
              <div class="map-dots"></div>
              <svg class="route-path" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M86 30 C 70 40, 58 28, 46 50 S 26 80, 13 88" vector-effect="non-scaling-stroke" /></svg>
              <div class="route-pin pin-china"><span class="pin-dot"></span><span class="pin-caption">{{ locale === 'fr' ? 'CHINE' : 'SHINA' }}</span></div>
              <div class="route-pin pin-mada"><span class="pin-dot"></span><span class="pin-caption">MADAGASCAR</span></div>
              <div class="parcel-card">
                <div class="parcel-top"><span class="parcel-symbol">M</span><span class="parcel-status"><i></i> {{ locale === 'fr' ? 'EN ROUTE' : 'AN-DALANA' }}</span></div>
                <div class="parcel-box"><div class="box-tape"></div><div class="box-glow"></div><span class="box-leaf">✳</span></div>
                <div class="parcel-bottom"><span class="parcel-label">{{ locale === 'fr' ? 'CHINE' : 'SHINA' }} <b>→</b> MADAGASCAR</span></div>
              </div>
              <div class="floating-tag tag-sourcing"><span class="tag-icon">⌕</span><span><b>Taobao · 1688</b></span></div>
              <div class="floating-tag tag-ariary"><span class="ariary-icon">Ar</span><span><b>{{ locale === 'fr' ? 'Devis en Ar' : 'Vidiny Ar' }}</b></span></div>
              <div class="art-spark spark-one">✳</div><div class="art-spark spark-two">✦</div>
            </div>
          </div>
        </div>

        <div class="page-width">
          <div class="hero-bottom">
            <div class="hero-stat"><span class="stat-icon icon-platform" aria-hidden="true">↗</span><span><small>{{ copy.statOne }}</small><b>{{ copy.statOneValue }}</b></span></div>
            <div class="hero-stat"><span class="stat-icon icon-language" aria-hidden="true">文</span><span><small>{{ copy.statTwo }}</small><b>{{ copy.statTwoValue }}</b></span></div>
            <div class="hero-stat"><span class="stat-icon icon-tracking" aria-hidden="true">◎</span><span><small>{{ copy.statThree }}</small><b>{{ copy.statThreeValue }}</b></span></div>
            <div v-if="rmbToMga" class="hero-stat"><span class="stat-icon icon-rate" aria-hidden="true">Ar</span><span><small>{{ locale === 'fr' ? 'Taux indicatif' : 'Taham-bola' }}</small><b>1 ¥ ≈ {{ formatMgaPrice(1) }} Ar</b></span></div>
          </div>
        </div>
      </section>

      <section id="catalog" class="catalog-section section-space">
        <div class="page-width">
          <div v-if="searched" class="section-heading catalog-heading results-heading">
            <div>
              <p class="section-kicker">{{ locale === 'fr' ? 'Recherche fournisseurs' : 'Fikarohana mpamatsy' }}</p>
              <h2>{{ resultHeading }}</h2>
              <div v-if="!remoteBusy && (resultSubheading || (searched.mode === 'image' && imagePreview))" class="results-source">
                <img v-if="searched.mode === 'image' && imagePreview" :src="imagePreview" :alt="locale === 'fr' ? 'Image recherchée' : 'Sary nokarohina'">
                <p v-if="resultSubheading" class="section-intro">{{ resultSubheading }}</p>
              </div>
            </div>
            <div class="catalog-tools">
              <a class="button button-small button-outline" href="#search"><span aria-hidden="true">⌕</span>{{ locale === 'fr' ? 'Modifier la recherche' : 'Hanova ny fikarohana' }}</a>
              <button type="button" class="button button-small button-text" @click="resetSearch">{{ locale === 'fr' ? 'Effacer' : 'Fafao' }}</button>
            </div>
          </div>
          <div v-else class="section-heading catalog-heading">
            <div>
              <p class="section-kicker">{{ copy.sourcesLabel }}</p>
              <h2>{{ copy.sourcesTitle }}</h2>
              <p class="section-intro">{{ copy.sourceIntro }}</p>
            </div>
            <div class="catalog-tools">
              <div class="segmented marketplace-switch" role="group" :aria-label="locale === 'fr' ? 'Site fournisseur' : 'Tsena'">
                <button type="button" :class="{ active: marketplace === '1688' }" :aria-pressed="marketplace === '1688'" @click="searchState.setChannel('1688')">1688</button>
                <button type="button" :class="{ active: marketplace === 'taobao' }" :aria-pressed="marketplace === 'taobao'" @click="searchState.setChannel('taobao')">Taobao</button>
              </div>
              <a class="button button-small button-outline" href="#search"><span aria-hidden="true">⌕</span>{{ locale === 'fr' ? 'Rechercher' : 'Hitady' }}</a>
            </div>
          </div>
          <input ref="imageInput" class="visually-hidden" type="file" accept="image/*" tabindex="-1" aria-hidden="true" :aria-label="locale === 'fr' ? 'Choisir une image' : 'Hisafidy sary'" @change="chooseImage">

          <div v-if="searched && searched.mode !== 'link'" class="results-toolbar">
            <form class="price-filter" @submit.prevent="searchState.applyFilters()">
              <span>{{ locale === 'fr' ? 'Prix' : 'Vidiny' }}</span>
              <input v-model="priceMin" type="number" min="0" step="0.01" inputmode="decimal" :placeholder="locale === 'fr' ? 'Min ¥' : 'Kely ¥'" :aria-label="locale === 'fr' ? 'Prix minimum' : 'Vidiny farany ambany'">
              <i aria-hidden="true">–</i>
              <input v-model="priceMax" type="number" min="0" step="0.01" inputmode="decimal" :placeholder="locale === 'fr' ? 'Max ¥' : 'Be ¥'" :aria-label="locale === 'fr' ? 'Prix maximum' : 'Vidiny farany ambony'">
              <button type="submit" class="button button-small button-outline" :disabled="remoteBusy">{{ locale === 'fr' ? 'Appliquer' : 'Ampiharo' }}</button>
            </form>
            <div class="segmented sort-switch" role="group" :aria-label="locale === 'fr' ? 'Trier par prix' : 'Alahatra araka ny vidiny'">
              <button type="button" :class="{ active: sort === '' }" :aria-pressed="sort === ''" @click="setSort('')">{{ locale === 'fr' ? 'Pertinence' : 'Mifanaraka' }}</button>
              <button type="button" :class="{ active: sort === 'PRICE_ASC' }" :aria-pressed="sort === 'PRICE_ASC'" @click="setSort('PRICE_ASC')">{{ locale === 'fr' ? 'Prix ↑' : 'Vidiny ↑' }}</button>
              <button type="button" :class="{ active: sort === 'PRICE_DESC' }" :aria-pressed="sort === 'PRICE_DESC'" @click="setSort('PRICE_DESC')">{{ locale === 'fr' ? 'Prix ↓' : 'Vidiny ↓' }}</button>
            </div>
          </div>

          <p v-if="remoteError" class="catalog-alert" role="status"><span aria-hidden="true">!</span>{{ remoteError }}</p>
          <div v-if="remoteBusy || (pending && remoteProducts === null)" class="catalog-state" role="status"><span class="loading-orbit"></span><p>{{ remoteBusy ? (locale === 'fr' ? 'Recherche chez les fournisseurs…' : 'Mitady ao amin’ny tsena…') : copy.loading }}</p></div>
          <div v-else-if="(error || catalog?.unavailable) && remoteProducts === null" class="catalog-state catalog-error" role="status"><span class="state-symbol">!</span><p>{{ copy.unavailable }}</p></div>
          <div v-else-if="products.length && !selectedRemoteProduct" class="product-grid">
            <article v-for="(product, index) in products" :key="product.id" class="product-card" :class="{ 'product-card-clickable': remoteProducts !== null }" :tabindex="remoteProducts !== null ? 0 : undefined" :role="remoteProducts !== null ? 'button' : undefined" @click="remoteProducts !== null && openRemoteProduct(product)" @keydown.enter="remoteProducts !== null && openRemoteProduct(product)">
              <div class="product-image" :class="`tone-${index % 4}`">
                <span class="product-placeholder" aria-hidden="true">{{ ['✳', '◈', '⌂', '✦'][index % 4] }}</span><img v-if="product.remoteImage || product.image?.storageUrl" :src="product.remoteImage || product.image?.storageUrl" :alt="product.image?.altText || product.title" loading="lazy" @load="markImageLoaded" @error="hideBrokenImage">
                <span class="product-platform">{{ sourceLabel(product.sourcePlatform) }}</span>
                <button v-if="remoteProducts !== null" type="button" class="heart-btn" :class="{ on: fav.isFav(product as any) }" :aria-pressed="fav.isFav(product as any)" :aria-label="fav.isFav(product as any) ? (locale === 'fr' ? 'Retirer des favoris' : 'Esorina amin’ny tiana') : (locale === 'fr' ? 'Ajouter aux favoris' : 'Ampidirina amin’ny tiana')" @click.stop="fav.toggle(product as any)"><span aria-hidden="true">{{ fav.isFav(product as any) ? '♥' : '♡' }}</span></button>
              </div>
              <div class="product-info">
                <h3>{{ product.title }}</h3>
                <p v-if="product.description">{{ product.description }}</p>
                <div class="product-price">
                  <span class="price-label">{{ copy.priceFrom }}</span>
                  <b class="price-cny">¥{{ formatter.format(Number(product.priceCny)) }} <small>{{ copy.productCny }}</small></b>
                  <strong v-if="rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</strong>
                </div>
              </div>
            </article>
          </div>
          <section v-if="selectedRemoteProduct" class="remote-product-detail" aria-live="polite">
            <button class="detail-close" type="button" :aria-label="locale === 'fr' ? 'Fermer' : 'Hidy'" @click="selectedRemoteProduct = null">×</button>
            <div class="remote-detail-gallery">
              <div class="remote-detail-main"><span class="product-placeholder">◈</span><video v-if="remoteVideo" :key="remoteVideo" class="detail-video" :src="remoteVideo" :poster="selectedRemoteProduct.images?.[0]" controls playsinline preload="none" @error="remoteVideoFailed = true"></video><p v-if="remoteVideo && remoteVideoFailed" class="video-error" role="alert">{{ locale === 'fr' ? 'La vidéo ne peut pas être lue.' : 'Tsy mety alefa ny horonantsary.' }}</p><img v-else-if="selectedRemoteProduct.images?.[remoteImageIndex]" :src="selectedRemoteProduct.images[remoteImageIndex]" :alt="selectedRemoteProduct.title" @load="markImageLoaded" @error="hideBrokenImage"></div>
              <button v-if="!remoteVideo && selectedRemoteProduct.videoUrls?.length" type="button" class="video-badge" @click="showRemoteVideo(0)"><span aria-hidden="true">▶</span>{{ locale === 'fr' ? 'Vidéo' : 'Horonantsary' }}</button>
              <div v-if="selectedRemoteProduct.images?.length > 1 || selectedRemoteProduct.videoUrls?.length" class="remote-detail-thumbs"><button v-for="(video, index) in selectedRemoteProduct.videoUrls || []" :key="video" type="button" class="video-thumb" :class="{ active: remoteVideoIndex === index }" :aria-label="locale === 'fr' ? 'Voir la vidéo' : 'Hijery ny horonantsary'" @click="showRemoteVideo(index)"><img v-if="selectedRemoteProduct.images?.[0]" :src="selectedRemoteProduct.images[0]" alt="" @error="hideBrokenImage"><span aria-hidden="true">▶</span></button><button v-for="(image, index) in selectedRemoteProduct.images" :key="image" type="button" :class="{ active: remoteVideoIndex === null && remoteImageIndex === index }" @click="showRemoteImage(index)"><img :src="image" :alt="`${selectedRemoteProduct.title} ${index + 1}`" @error="hideBrokenImage"></button></div>
            </div>
            <div class="remote-detail-copy">
              <p class="section-kicker">{{ sourceLabel(selectedRemoteProduct.channel === '1688' ? 'ALIBABA_1688' : 'TAOBAO') }} · {{ selectedRemoteProduct.sellerName || (locale === 'fr' ? 'Fournisseur' : 'Mpamatsy') }}</p>
              <h3>{{ selectedRemoteProduct.title }}</h3>
              <p v-if="selectedRemoteProduct.titleOriginal" class="original-title">{{ selectedRemoteProduct.titleOriginal }}</p>
              <div class="remote-detail-price">¥{{ formatter.format(selectedRemoteProduct.priceCny || 0) }} <small>CNY</small><strong v-if="rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(selectedRemoteProduct.priceCny) }} Ar</strong></div>
              <div class="buy-box">
                <div v-if="remoteVariants.length" class="buy-variants"><p class="buy-label">{{ locale === 'fr' ? 'Variante' : 'Karazany' }} <span>{{ remoteVariants.length }}</span></p><div class="buy-variant-list" role="radiogroup" :aria-label="locale === 'fr' ? 'Choisir une variante' : 'Hifidy karazany'"><button v-for="(variant, index) in remoteVariants" :key="variant.sku_id" type="button" role="radio" :aria-checked="remoteVariantIndex === index" :class="{ active: remoteVariantIndex === index }" :disabled="variant.stock === 0" @click="remoteVariantIndex = index"><img v-if="variant.image" :src="proxyProductImage(variant.image)" alt="" @error="hideBrokenImage"><span>{{ variantLabel(variant) }}</span><small><template v-if="variant.price?.display_amount != null">¥{{ formatter.format(variant.price.display_amount) }} · </template>{{ locale === 'fr' ? 'stock' : 'tahiry' }} {{ variant.stock ?? '—' }}</small></button></div></div>
                <button type="button" class="button button-outline fav-detail" :aria-pressed="fav.isFav(selectedRemoteProduct)" @click="fav.toggle(selectedRemoteProduct)"><span aria-hidden="true">{{ fav.isFav(selectedRemoteProduct) ? '♥' : '♡' }}</span> {{ fav.isFav(selectedRemoteProduct) ? (locale === 'fr' ? 'Dans vos favoris' : 'Ao amin’ny tiana') : (locale === 'fr' ? 'Ajouter aux favoris' : 'Ampidirina amin’ny tiana') }}</button>
                <div class="buy-row">
                  <div class="buy-quantity"><p class="buy-label">{{ locale === 'fr' ? 'Quantité' : 'Isa' }}<small v-if="remoteMinQuantity > 1"> · {{ locale === 'fr' ? 'minimum' : 'farafahakeliny' }} {{ remoteMinQuantity }}</small></p><div class="stepper"><button type="button" :disabled="remoteQuantity <= remoteMinQuantity" :aria-label="locale === 'fr' ? 'Diminuer' : 'Ahena'" @click="remoteQuantity = Math.max(remoteMinQuantity, remoteQuantity - 1)">−</button><input v-model.number="remoteQuantity" type="number" inputmode="numeric" :min="remoteMinQuantity" max="999" :aria-label="locale === 'fr' ? 'Quantité' : 'Isa'" @change="remoteQuantity = Math.min(999, Math.max(remoteMinQuantity, Math.trunc(Number(remoteQuantity)) || remoteMinQuantity))"><button type="button" :disabled="remoteQuantity >= 999" :aria-label="locale === 'fr' ? 'Augmenter' : 'Ampitomboina'" @click="remoteQuantity = Math.min(999, remoteQuantity + 1)">+</button></div></div>
                  <button type="button" class="button button-primary add-cart-button" :disabled="remoteDetailBusy || remoteVariant?.stock === 0" @click="addRemoteToCart"><span aria-hidden="true">🛒</span>{{ locale === 'fr' ? 'Ajouter au panier' : 'Ampidiro ao anaty harona' }}</button>
                </div>
                <p class="buy-total">{{ locale === 'fr' ? 'Total indicatif' : 'Totaliny tombana' }} : <strong>¥{{ formatter.format(Number(centsToString((toCents(remoteUnitPrice) ?? 0) * remoteQuantity))) }}</strong><span v-if="rmbToMga"> · ≈ {{ formatMgaPrice(centsToString((toCents(remoteUnitPrice) ?? 0) * remoteQuantity)) }} Ar</span></p>
                <div v-if="shipEstimate || shipBusy" class="ship-est">
                  <strong>{{ locale === 'fr' ? 'Transport Chine → Madagascar' : 'Fitaterana Sina → Madagasikara' }}</strong>
                  <template v-if="shipEstimate">
                    <label class="ship-opt" :class="{ on: transportMode === 'SEA' }"><input v-model="transportMode" type="radio" value="SEA"> <span>🚢 {{ locale === 'fr' ? 'Bateau' : 'Sambo' }}</span> <em>≈ {{ mgaText(Number(shipEstimate.sea.costMga)) }} Ar · {{ (shipEstimate.sea.daysMin / 30).toFixed(0) }}–{{ (shipEstimate.sea.daysMax / 30).toFixed(1) }} {{ locale === 'fr' ? 'mois' : 'volana' }}</em></label>
                    <label class="ship-opt" :class="{ on: transportMode === 'AIR' }"><input v-model="transportMode" type="radio" value="AIR"> <span>✈️ {{ locale === 'fr' ? 'Avion' : 'Fiaramanidina' }}</span> <em>≈ {{ mgaText(Number(shipEstimate.air.costMga)) }} Ar · {{ shipEstimate.air.daysMin }}–{{ shipEstimate.air.daysMax }} {{ locale === 'fr' ? 'jours' : 'andro' }}</em></label>
                    <p class="ship-total">{{ locale === 'fr' ? 'Total avec transport' : 'Total miaraka amin’ny fitaterana' }} : <strong>≈ {{ mgaText(productsMgaNum + shipCostMga) }} Ar</strong></p>
                    <p v-if="shipEstimate.confidence === 'ESTIMATED'" class="ship-warn">⚠️ {{ locale === 'fr' ? 'Transport estimé (marge incluse) : un complément pourra être demandé après pesée réelle.' : 'Tombanana ny fitaterana: mety hangatahana fanampiana aorian’ny fandanjana.' }}</p>
                  </template>
                  <p v-else>…</p>
                </div>
              </div>
              <p v-if="remoteDetailBusy" role="status">{{ locale === 'fr' ? 'Chargement des détails complets…' : 'Eo am-pamakiana ny antsipiriany…' }}</p>
              <p v-if="selectedRemoteProduct.description">{{ selectedRemoteProduct.description }}</p>
              <div v-if="selectedRemoteProduct.attributes?.length" class="remote-attributes"><h4>{{ locale === 'fr' ? 'Caractéristiques' : 'Toetoetra' }}</h4><p v-for="attribute in selectedRemoteProduct.attributes" :key="attribute.name || attribute.original_name"><strong>{{ attribute.name || attribute.original_name }}</strong> {{ attribute.value || attribute.original_value }}</p></div>
              <div v-if="selectedRemoteProduct.variants?.length" class="remote-attributes"><h4>{{ locale === 'fr' ? 'Variantes et stock' : 'Karazany sy tahiry' }}</h4><p v-for="variant in selectedRemoteProduct.variants" :key="variant.sku_id"><strong>{{ variantLabel(variant) }}</strong><span> · {{ locale === 'fr' ? 'stock' : 'tahiry' }} {{ variant.stock }}<span v-if="variant.price?.display_amount != null"> · ¥{{ formatter.format(variant.price.display_amount) }}</span></span></p></div>
              <div class="remote-detail-links"><a v-if="selectedRemoteProduct.source_url" :href="selectedRemoteProduct.source_url" target="_blank" rel="noopener noreferrer">{{ locale === 'fr' ? 'Voir la page fournisseur' : 'Hijery ny pejin’ny mpamatsy' }} ↗</a><button v-if="canOpenShop" type="button" class="button button-outline button-small shop-items-button" @click="openShop">{{ locale === 'fr' ? 'Voir les produits de la boutique' : 'Hijery ny vokatra rehetra ao amin’ny fivarotana' }}</button></div>
            </div>
            <section v-if="shop && canOpenShop && shop.sellerId === String(selectedRemoteProduct.seller?.id)" id="shop-items" class="shop-items" aria-live="polite">
              <div class="shop-items-head">
                <div><p class="section-kicker">{{ locale === 'fr' ? 'Boutique 1688' : 'Fivarotana 1688' }}</p><h3>{{ shop.name || (locale === 'fr' ? 'Produits de la boutique' : 'Vokatry ny fivarotana') }}</h3><p v-if="!shop.busy && !shop.error">{{ locale === 'fr' ? `${shop.total} produit${shop.total > 1 ? 's' : ''} dans cette boutique` : `Vokatra ${shop.total} ao amin’ny fivarotana` }}</p></div>
                <div class="segmented sort-switch" role="group" :aria-label="locale === 'fr' ? 'Trier' : 'Filaharana'"><button v-for="option in [{ value: '', fr: 'Pertinence', mg: 'Mifanaraka' }, { value: 'PRICE_ASC', fr: 'Prix ↑', mg: 'Vidiny ↑' }, { value: 'PRICE_DESC', fr: 'Prix ↓', mg: 'Vidiny ↓' }]" :key="option.value" type="button" :class="{ active: shop.sort === option.value }" :aria-pressed="shop.sort === option.value" :disabled="shop.busy" @click="setShopSort(option.value as any)">{{ locale === 'fr' ? option.fr : option.mg }}</button></div>
              </div>
              <div v-if="shop.busy" class="catalog-state" role="status"><span class="loading-orbit"></span><p>{{ locale === 'fr' ? 'Chargement des produits de la boutique…' : 'Eo am-pamakiana ny vokatry ny fivarotana…' }}</p></div>
              <div v-else-if="shop.error" class="catalog-state catalog-error" role="alert"><span class="state-symbol">!</span><p>{{ shop.error }}</p><button type="button" class="button button-text" @click="loadShop()">{{ locale === 'fr' ? 'Réessayer' : 'Andramo indray' }}</button></div>
              <div v-else-if="shop.items.length" class="product-grid shop-grid">
                <article v-for="(product, index) in shop.items" :key="product.id" class="product-card product-card-clickable" tabindex="0" role="button" @click="openShopProduct(product)" @keydown.enter="openShopProduct(product)">
                  <div class="product-image" :class="`tone-${index % 4}`"><span class="product-placeholder" aria-hidden="true">{{ ['✳', '◈', '⌂', '✦'][index % 4] }}</span><img v-if="product.remoteImage" :src="product.remoteImage" :alt="product.title" loading="lazy" @load="markImageLoaded" @error="hideBrokenImage"></div>
                  <div class="product-info"><h3>{{ product.title }}</h3><div class="product-price"><span class="price-label">{{ copy.priceFrom }}</span><b class="price-cny">¥{{ formatter.format(Number(product.priceCny)) }} <small>{{ copy.productCny }}</small></b><strong v-if="rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</strong></div></div>
                </article>
              </div>
              <p v-else class="catalog-empty">{{ locale === 'fr' ? 'Aucun produit trouvé dans cette boutique.' : 'Tsy misy vokatra hita ao amin’ity fivarotana ity.' }}</p>
              <div v-if="!shop.busy && !shop.error && shop.items.length && (shop.hasNext || shop.total > 20)" class="shop-more">
                <p v-if="shop.moreError" class="shop-more-error" role="alert">{{ shop.moreError }}</p>
                <button v-if="shop.hasNext" type="button" class="button button-outline" :disabled="shop.moreBusy" @click="loadShop(true)"><span v-if="shop.moreBusy" class="loading-orbit shop-more-spinner" aria-hidden="true"></span>{{ shop.moreBusy ? (locale === 'fr' ? 'Chargement…' : 'Eo am-pamakiana…') : (locale === 'fr' ? 'Charger plus de produits' : 'Hampiseho vokatra hafa') }}</button>
                <p class="shop-more-count">{{ locale === 'fr' ? `${shop.items.length} produits affichés sur ${shop.total}` : `Vokatra ${shop.items.length} voaseho amin’ny ${shop.total}` }}</p>
              </div>
            </section>
          </section>
          <div v-if="!remoteBusy && !pending && !products.length && remoteProducts === null && !error && !catalog?.unavailable" class="catalog-empty">
            <div class="empty-illustration" aria-hidden="true"><span class="empty-sun"></span><span class="empty-box"><i></i><b></b></span><span class="empty-star">✳</span></div>
            <div class="empty-copy">
              <p class="section-kicker">{{ productCount }} {{ locale === 'fr' ? 'produit disponible' : 'vokatra azo jerena' }}</p>
              <h3>{{ copy.emptyTitle }}</h3>
              <p>{{ copy.emptyText }}</p>
              <a class="button button-small button-primary" href="#search"><span aria-hidden="true">⌕</span>{{ locale === 'fr' ? 'Rechercher sur 1688 ou Taobao' : 'Hitady ao amin’ny 1688 na Taobao' }}</a>
            </div>
          </div>
          <p class="catalog-footnote"><span aria-hidden="true">ⓘ</span>{{ copy.catalogNote }}</p>
        </div>
      </section>

      <section data-reveal id="how-it-works" class="steps-section section-space">
        <div class="page-width">
          <div class="center-heading"><p class="section-kicker">{{ copy.howEyebrow }}</p><h2>{{ copy.howTitle }}</h2><p class="section-intro">{{ copy.howIntro }}</p></div>
          <ol class="steps-grid">
            <li class="step-card"><span class="step-number">01</span><div class="step-illustration step-search" aria-hidden="true"><span class="search-lens"></span><i class="sparkle">✳</i><i class="tiny-dot"></i></div><h3>{{ copy.stepOneTitle }}</h3><p>{{ copy.stepOneText }}</p></li>
            <li class="step-card"><span class="step-number">02</span><div class="step-illustration step-quote" aria-hidden="true"><span class="quote-sheet"><i></i><i></i><b>Ar</b></span><i class="quote-check">✓</i></div><h3>{{ copy.stepTwoTitle }}</h3><p>{{ copy.stepTwoText }}</p></li>
            <li class="step-card"><span class="step-number">03</span><div class="step-illustration step-delivery" aria-hidden="true"><span class="delivery-box"><i></i></span><span class="delivery-route"></span><i class="delivery-star">✦</i></div><h3>{{ copy.stepThreeTitle }}</h3><p>{{ copy.stepThreeText }}</p></li>
          </ol>
        </div>
      </section>

      <section data-reveal id="why-us" class="trust-section section-space">
        <div class="page-width trust-layout">
          <div class="trust-heading">
            <p class="section-kicker">{{ copy.trustEyebrow }}</p>
            <h2>{{ copy.trustTitle }}</h2>
            <div class="trust-stamp" aria-hidden="true"><span>✳</span><small>MADA<br>TAOBAO</small></div>
          </div>
          <div class="trust-list">
            <article class="trust-row"><span class="trust-icon trust-ariary" aria-hidden="true">Ar</span><div><h3>{{ copy.trustOne }}</h3><p>{{ copy.trustOneText }}</p></div><span class="trust-check" aria-hidden="true">✓</span></article>
            <article class="trust-row"><span class="trust-icon trust-warehouse" aria-hidden="true">⌂</span><div><h3>{{ copy.trustTwo }}</h3><p>{{ copy.trustTwoText }}</p></div><span class="trust-check" aria-hidden="true">✓</span></article>
            <article class="trust-row"><span class="trust-icon trust-route" aria-hidden="true">↗</span><div><h3>{{ copy.trustThree }}</h3><p>{{ copy.trustThreeText }}</p></div><span class="trust-check" aria-hidden="true">✓</span></article>
          </div>
        </div>
      </section>

      <section data-reveal id="contact" class="contact-section page-width">
        <div class="contact-card">
          <div class="contact-decoration" aria-hidden="true">✳</div>
          <div class="contact-copy"><p class="section-kicker">MadaTaobao</p><h2>{{ copy.ctaTitle.replace(' ?', ' ?') }}</h2><p>{{ copy.ctaText }}</p></div>
          <div class="contact-actions">
            <a class="button button-light" href="#search">{{ copy.ctaButton }} <span aria-hidden="true">↗</span></a>
          </div>
        </div>
      </section>
    </main>

    <p v-if="cartToast" class="cart-toast" role="status" aria-live="polite">{{ cartToast }} <NuxtLink to="/panier">{{ locale === 'fr' ? 'Voir le panier' : 'Hijery ny harona' }} →</NuxtLink></p>
    <footer class="site-footer">
      <div class="page-width footer-inner">
        <div class="footer-brand-block">
          <NuxtLink class="brand footer-brand" to="/"><span class="brand-mark"><span></span><span></span><span></span></span><span class="brand-word">mada<span>taobao</span></span></NuxtLink>
          <p>{{ copy.footerLine }}</p>
        </div>
        <nav class="footer-links" :aria-label="locale === 'fr' ? 'Liens du pied de page' : 'Rohy ambany'">
          <a href="#catalog">{{ copy.navCatalog }}</a>
          <a href="#how-it-works">{{ copy.navHow }}</a>
          <a href="#why-us">{{ copy.navWhy }}</a>
        </nav>
        <ul class="footer-services">
          <li v-for="service in copy.footerServices.split(' · ')" :key="service"><span aria-hidden="true">✓</span>{{ service }}</li>
        </ul>
      </div>
      <div class="page-width footer-bottom"><small>© {{ new Date().getFullYear() }} MadaTaobao · <NuxtLink class="footer-legal" to="/suppression-donnees">{{ locale === 'mg' ? 'Famafana ny angona' : 'Supprimer vos données' }}</NuxtLink></small><small>Taobao · 1688 → Madagascar</small></div>
    </footer>
  </div>
</template>
