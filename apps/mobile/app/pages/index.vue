<script setup lang="ts">
import { demoOrder, demoProducts, type DemoProduct } from '../data/demoProducts';

type Locale = 'fr' | 'mg';
type Tab = 'home' | 'search' | 'orders' | 'account';
type Screen = 'main' | 'product' | 'estimate';
type AppProduct = DemoProduct & { isDemo: boolean; providerProduct?: boolean; imageUrl?: string; imageUrls?: string[]; sku?: string; sourceUrl?: string; titleOriginal?: string; sellerName?: string; brand?: string; shippingFrom?: string; stock?: number; minimumOrder?: number; attributeDetails?: string[]; skuVariants?: Array<{ id: string; label: string; price?: string; stock?: number; image?: string }> };
type HioBuyItem = { id: string; channel: '1688' | 'taobao'; source_product_id: string; source_url?: string; title?: { original?: string; translated?: string }; price?: { original_amount?: number; display_amount?: number; promotion_amount?: number; original_currency?: string }; image?: string; seller?: { name?: string } };
type CatalogResponse = { success: boolean; unavailable?: boolean; data?: { items: Array<{
  id: string; sku: string; title: string; description?: string | null; sourcePlatform: string; priceCny: string;
  image?: { storageUrl: string; altText?: string | null } | null; category?: { name: string } | null;
}> } };

const locale = useState<Locale>('mada-locale', () => 'fr');
const accessToken = useState<string>('mada-mobile-access-token', () => '');
const tab = ref<Tab>('search');
const screen = ref<Screen>('main');
const search = ref('');
const marketplace = ref<'1688' | 'taobao'>('1688');
const searchMode = ref<'keyword' | 'image' | 'link'>('keyword');
const hioBuyResults = ref<AppProduct[] | null>(null);
const hioBuyBusy = ref(false);
const hioBuyError = ref('');
const linkInput = ref('');
const photoInput = ref<HTMLInputElement | null>(null);
const photoPreview = ref('');
const selectedProduct = ref<AppProduct | null>(null);
const selectedImageIndex = ref(0);
const selectedVariantIndex = ref(0);
const detailBusy = ref(false);
const selectedColor = ref(0);
const selectedSize = ref(0);
const quantity = ref(1);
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
  home: 'Home', searchTab: 'Hitady', orders: 'Kaomandy', account: 'Kaonty',
  hero: 'Mitadiava sy manafatra entana avy any Shina', search: 'Hitady vokatra…', paste: 'Apetaho ny rohy Taobao / 1688', photo: 'Mitadiava amin’ny sary',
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
  home: 'Accueil', searchTab: 'Recherche', orders: 'Commandes', account: 'Compte',
  hero: 'Trouvez et commandez vos produits de Chine', search: 'Rechercher un produit…', paste: 'Coller un lien Taobao / 1688', photo: 'Rechercher par photo',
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

function openTab(value: Tab) {
  screen.value = 'main';
  tab.value = value;
}

function selectSearchMode(mode: 'keyword' | 'image' | 'link') {
  searchMode.value = mode;
  if (mode === 'image') photoInput.value?.click();
}

async function openProduct(product: AppProduct) {
  selectedProduct.value = product;
  selectedImageIndex.value = 0;
  selectedVariantIndex.value = 0;
  selectedColor.value = 0;
  selectedSize.value = Math.max(0, product.sizes.indexOf('42'));
  quantity.value = Math.max(1, product.minimumOrder || 1);
  screen.value = 'product';
  if (!product.providerProduct || product.isDemo) return;
  detailBusy.value = true;
  try {
    const channel = product.sourcePlatform === '1688' ? '1688' : 'taobao';
    const result = await $fetch<{ product?: any }>('/api/products/detail', { method: 'POST', body: { channel, id: product.id, language: locale.value } });
    const detail = mapHioBuyProduct(result.product ?? result);
    selectedProduct.value = { ...product, ...detail, id: product.id, providerProduct: true, imageUrl: detail.imageUrl || product.imageUrl, imageUrls: detail.imageUrls?.length ? detail.imageUrls : product.imageUrls };
    quantity.value = Math.max(1, selectedProduct.value.minimumOrder || 1);
  } catch (error: any) {
    notify(error?.data?.statusMessage || (locale.value === 'mg' ? 'Tsy voaray ny antsipiriany feno.' : 'Les détails complets ne sont pas disponibles.'));
  } finally { detailBusy.value = false; }
}

async function searchHioBuy() {
  if (searchMode.value === 'image') { photoInput.value?.click(); return; }
  if (searchMode.value === 'link') { linkInput.value = search.value.trim(); await saveSourceLink(); return; }
  if (search.value.trim().length < 2) {
    hioBuyError.value = locale.value === 'mg' ? 'Manorata teny 2 farafahakeliny.' : 'Saisissez au moins 2 caractères.';
    return;
  }
  hioBuyBusy.value = true;
  hioBuyError.value = '';
  try {
    const result = await $fetch<{ items?: HioBuyItem[]; data?: { items?: HioBuyItem[] } }>('/api/products/search', {
      method: 'POST', body: { channel: marketplace.value, keyword: search.value.trim(), page: 1, page_size: 20, language: locale.value },
    });
    const items = result.items ?? result.data?.items ?? [];
    hioBuyResults.value = items.map(mapHioBuyProduct);
    if (!items.length) hioBuyError.value = copy.value.noResults;
  } catch (error: any) {
    hioBuyResults.value = null;
    hioBuyError.value = error?.data?.statusMessage || (locale.value === 'mg' ? 'Tsy mandeha ny fikarohana. Hamarino ny fanalahidy HioBuy.' : 'Recherche indisponible. Vérifiez la clé API HioBuy du serveur.');
  } finally {
    hioBuyBusy.value = false;
  }
}

function proxyProductImage(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  let source = value.trim();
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
    sellerName: item.seller?.name, brand: item.metadata?.brand, shippingFrom: item.shipping?.shipping_from,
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

function goBack() {
  screen.value = screen.value === 'estimate' ? 'product' : 'main';
  if (screen.value === 'main') tab.value = 'home';
}

async function saveSourceLink() {
  const value = linkInput.value.trim();
  if (!/^https?:\/\//i.test(value)) {
    notify(locale.value === 'mg' ? 'Ampidiro rohy Taobao na 1688 manan-kery.' : 'Saisissez un lien Taobao ou 1688 valide.');
    return;
  }
  localStorage.setItem('mada-demo-product-link', value);
  hioBuyBusy.value = true;
  hioBuyError.value = '';
  try {
    const result = await $fetch<{ product?: any; data?: { product?: any } }>('/api/products/detail', { method: 'POST', body: { url: value, language: locale.value } });
    selectedProduct.value = mapHioBuyProduct(result.product ?? result.data?.product ?? result);
    screen.value = 'product';
  } catch (error: any) {
    hioBuyError.value = error?.data?.statusMessage || (locale.value === 'mg' ? 'Tsy afaka namaky ilay rohy.' : 'Impossible de lire ce lien produit.');
    notify(hioBuyError.value);
  } finally { hioBuyBusy.value = false; }
}

async function handlePhoto(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) return notify(locale.value === 'mg' ? 'Misafidiana sary azafady.' : 'Choisissez un fichier image.');
  if (file.size > 4 * 1024 * 1024) return notify(locale.value === 'mg' ? 'Latsaky ny 4 MB ny sary.' : 'Choisissez une image de moins de 4 Mo.');
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value);
  photoPreview.value = URL.createObjectURL(file);
  hioBuyBusy.value = true;
  hioBuyError.value = '';
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
    const result = await $fetch<{ items?: any[]; data?: { items?: any[] } }>('/api/products/search-by-image', { method: 'POST', body: { channel: marketplace.value, image_base64: dataUrl.split(',')[1], language: locale.value } });
    hioBuyResults.value = (result.items ?? result.data?.items ?? []).map(mapHioBuyProduct);
    tab.value = 'search';
    if (!hioBuyResults.value.length) hioBuyError.value = copy.value.noResults;
  } catch (error: any) {
    hioBuyError.value = error?.data?.statusMessage || copy.value.photoHint;
    notify(hioBuyError.value);
  } finally { hioBuyBusy.value = false; }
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

async function logoutSession() {
  try {
    await $fetch('/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${accessToken.value}`, 'x-locale': locale.value } });
  } finally {
    accessToken.value = '';
    authMessage.value = '';
  }
}

onMounted(() => {
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
  if (!accessToken.value) {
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

    <header class="app-bar" :class="{ 'app-bar-dark': tab === 'home' && screen === 'main' }">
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
      <h1 v-else class="screen-title">{{ screen === 'product' ? copy.detail : screen === 'estimate' ? copy.exampleQuote : tab === 'search' ? copy.searchTitle : tab === 'orders' ? copy.orderTitle : copy.accountTitle }}</h1>
      <div v-if="screen !== 'main'" class="app-bar-actions"><button class="icon-button" :aria-label="locale === 'mg' ? 'Zarao' : 'Partager'" @click="notify(locale === 'mg' ? 'Azo zaraina rehefa avoaka ny entana.' : 'Le partage sera disponible après publication.')">↗</button><button class="icon-button" :aria-label="locale === 'mg' ? 'Tiana' : 'Favori'" @click="notify(locale === 'mg' ? 'Voatahiry ao amin’ny lisitra demo.' : 'Ajouté aux favoris de démonstration.')">♡</button></div>
    </header>

    <main class="app-content">
      <template v-if="screen === 'main' && tab === 'home'">
        <section class="home-hero">
          <div class="hero-copy"><p class="hero-eyebrow">MADA TAOBAO · MADAGASCAR</p><h2>{{ copy.hero }}</h2></div>
          <label class="hero-search"><span>⌕</span><input v-model="search" :placeholder="copy.search" @focus="tab = 'search'"><kbd>⌕</kbd></label>
          <div class="hero-decoration" aria-hidden="true"><span>中</span><i>✦</i></div>
        </section>

        <section v-if="usingDemo" class="demo-banner"><span class="demo-dot"></span><div><strong>{{ copy.demo }}</strong><p>{{ copy.demoNote }}</p></div></section>
        <section class="link-actions" aria-label="Actions produit">
          <div class="action-tile link-tile"><span class="action-icon">↗</span><strong>{{ copy.paste }}</strong><input v-model="linkInput" :placeholder="copy.linkHint" @keyup.enter="saveSourceLink"><button @click="saveSourceLink">{{ locale === 'mg' ? 'Tehirizo' : 'Continuer' }}</button></div>
          <button class="action-tile photo-tile" @click="photoInput?.click()"><span class="action-icon">▧</span><strong>{{ copy.photo }}</strong><img v-if="photoPreview" :src="photoPreview" alt="Aperçu de la photo sélectionnée"><span v-else class="tile-subtext">{{ locale === 'mg' ? 'Ampidiro sary' : 'Ajouter une image' }}</span></button>
          <input ref="photoInput" class="visually-hidden" type="file" accept="image/*" @change="handlePhoto">
        </section>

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
          <div v-if="pending" class="inline-state">{{ locale === 'mg' ? 'Eo am-pamakiana…' : 'Chargement…' }}</div>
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
        <div class="search-page"><div class="search-panel">
          <div class="marketplace-switch" role="group" :aria-label="locale === 'mg' ? 'Tsena' : 'Marketplace'"><button :class="{ active: marketplace === '1688' }" @click="marketplace = '1688'; hioBuyResults = null">1688</button><button :class="{ active: marketplace === 'taobao' }" @click="marketplace = 'taobao'; hioBuyResults = null">Taobao</button></div>
          <label v-if="searchMode !== 'image'" class="search-input"><span>{{ searchMode === 'link' ? '↗' : '⌕' }}</span><input v-model="search" autofocus :placeholder="searchMode === 'link' ? (locale === 'mg' ? 'Apetaho eto ny rohin’ny vokatra' : 'Collez le lien du produit ici') : (locale === 'mg' ? 'Hitady vokatra…' : 'Rechercher un produit…')" @keyup.enter="searchHioBuy"><button v-if="search" :aria-label="locale === 'mg' ? 'Fafao' : 'Effacer'" @click="search = ''; hioBuyResults = null">×</button></label>
          <div v-else class="image-upload-control"><span class="upload-image-icon">▧</span><div><strong>{{ photoPreview ? (locale === 'mg' ? 'Sary voafidy' : 'Image sélectionnée') : (locale === 'mg' ? 'Ampidiro ny sarinao' : 'Ajoutez une image produit') }}</strong><small>{{ photoPreview ? (locale === 'mg' ? 'Vonona hikaroka' : 'Prête pour la recherche') : (locale === 'mg' ? 'PNG na JPEG · hatramin’ny 4 MB' : 'PNG ou JPEG · 4 Mo maximum') }}</small></div><button type="button" @click="photoInput?.click()">{{ photoPreview ? (locale === 'mg' ? 'Hanova' : 'Changer') : (locale === 'mg' ? 'Misafidy' : 'Choisir une image') }}</button></div>
          <div class="search-mode-row" role="group" :aria-label="locale === 'mg' ? 'Karazana fikarohana' : 'Type de recherche'"><button :class="{ active: searchMode === 'keyword' }" @click="selectSearchMode('keyword')"><span>⌕</span>{{ locale === 'mg' ? 'Fikarohana' : 'Recherche' }}</button><button :class="{ active: searchMode === 'image' }" @click="selectSearchMode('image')"><span>▧</span>{{ locale === 'mg' ? 'Fikarohana amin’ny sary' : 'Recherche image' }}</button><button :class="{ active: searchMode === 'link' }" @click="selectSearchMode('link')"><span>↗</span>{{ locale === 'mg' ? 'Fikarohana amin’ny rohy' : 'Recherche par lien' }}</button></div>
          <button class="marketplace-search" :disabled="hioBuyBusy" @click="searchHioBuy">{{ hioBuyBusy ? '…' : (locale === 'mg' ? 'Hitady' : 'Rechercher') }}</button>
          <input ref="photoInput" class="visually-hidden" type="file" accept="image/*" @change="handlePhoto">
          </div>
          <p v-if="hioBuyError" class="search-feedback" role="status">{{ hioBuyError }}</p>
          <div v-if="hioBuyBusy" class="inline-state" role="status">{{ locale === 'mg' ? 'Mitady ao amin’ny tsena…' : 'Recherche sur la marketplace…' }}</div>
          <div v-if="usingDemo" class="demo-banner compact-demo"><span class="demo-dot"></span><div><strong>{{ copy.demo }}</strong><p>{{ copy.demoNote }}</p></div></div>
          <div v-if="filteredProducts.length" class="product-grid search-grid"><button v-for="product in filteredProducts" :key="product.id" class="product-card" @click="openProduct(product)"><span v-if="product.isDemo" class="demo-chip">DEMO</span><span class="product-image" :class="`tone-${product.color}`"><span class="product-image-fallback">{{ product.icon }}</span><img v-if="product.imageUrl" :src="product.imageUrl" :alt="product.title" @load="markImageLoaded" @error="hideBrokenImage"></span><span class="product-content"><strong>{{ locale === 'mg' ? product.titleMg : product.title }}</strong><small>¥ {{ product.priceCny }} · {{ product.sourcePlatform }}</small><small v-if="!product.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(product.priceCny) }} Ar</small><span v-if="product.isDemo" class="stars">★ {{ product.rating }} <i>({{ product.reviews }})</i></span></span></button></div>
          <p v-else-if="!hioBuyError" class="empty-products">{{ copy.noResults }}</p>
        </div>
      </template>

      <template v-else-if="screen === 'main' && tab === 'orders'">
        <section class="demo-banner order-demo"><span class="demo-dot"></span><div><strong>{{ copy.demoOrder }}</strong><p>{{ copy.demoNote }}</p></div></section>
        <article class="order-card"><div class="order-card-top"><div class="order-box-icon">⬡</div><div><small>{{ copy.orderNumber }} n° {{ demoOrder.number }}</small><strong>{{ locale === 'mg' ? demoOrder.product.titleMg : demoOrder.product.title }}</strong><span class="transit-chip">{{ copy.inTransit }}</span></div></div><p class="order-date">1 article · {{ demoOrder.date }}</p></article>
        <section class="timeline-section"><h2 class="section-title">{{ locale === 'mg' ? 'Dingana amin’ny kaomandy' : 'Étapes de ma commande' }}</h2><ol class="timeline"><li v-for="(event, index) in demoOrder.events" :key="event.fr" :class="{ done: event.done, current: index === 3 }"><span class="timeline-dot">{{ event.done ? '✓' : '' }}</span><div><strong>{{ locale === 'mg' ? event.mg : event.fr }}</strong><small>{{ event.date }}</small><div v-if="index === 3" class="warehouse-photos"><span>📦</span><span>✓</span><span>MT</span></div></div></li></ol></section>
      </template>

      <template v-else-if="screen === 'main' && tab === 'account'">
        <section class="account-welcome"><div class="account-avatar">M</div><h2>{{ accessToken ? (locale === 'mg' ? 'Tafiditra ianao' : 'Vous êtes connecté') : copy.accountTitle }}</h2><p>{{ copy.accountText }}</p></section>
        <div v-if="!accessToken" class="auth-card"><div class="auth-switch"><button :class="{ active: loginMode === 'login' }" @click="loginMode = 'login'; authMessage = ''">{{ copy.signIn }}</button><button :class="{ active: loginMode === 'register' }" @click="loginMode = 'register'; authMessage = ''">{{ copy.signUp }}</button></div>
          <form @submit.prevent="submitAuth"><template v-if="loginMode === 'register'"><div class="form-row"><label><span>{{ copy.firstName }}</span><input v-model="registerFirstName" required autocomplete="given-name"></label><label><span>{{ copy.lastName }}</span><input v-model="registerLastName" required autocomplete="family-name"></label></div><label><span>{{ copy.email }}</span><input v-model="registerEmail" type="email" required autocomplete="email"></label></template><label v-else><span>{{ copy.email }}</span><input v-model="loginIdentifier" required autocomplete="username"></label><label><span>{{ copy.password }}</span><input v-model="loginPassword" type="password" required :minlength="loginMode === 'register' ? 12 : 1" autocomplete="current-password"></label><button class="primary-button auth-submit" :disabled="authBusy">{{ authBusy ? '…' : loginMode === 'login' ? copy.signIn : copy.signUp }}</button><p v-if="authMessage" class="auth-message" role="status">{{ authMessage }}</p></form>
          <p class="auth-toggle">{{ loginMode === 'login' ? copy.noAccount : copy.hasAccount }} <button @click="loginMode = loginMode === 'login' ? 'register' : 'login'; authMessage = ''">{{ loginMode === 'login' ? copy.signUp : copy.signIn }}</button></p>
        </div>
        <div class="account-menu"><button @click="notify(locale === 'mg' ? 'Ho ampidirina tsikelikely.' : 'Disponible prochainement.')"><span>⌖</span>{{ locale === 'mg' ? 'Adiresy' : 'Mes adresses' }}<i>›</i></button><button @click="notify(locale === 'mg' ? 'Ho ampidirina tsikelikely.' : 'Disponible prochainement.')"><span>◷</span>{{ locale === 'mg' ? 'Fanampiana' : 'Centre d’aide' }}<i>›</i></button><button v-if="accessToken" @click="logoutSession"><span>↪</span>{{ locale === 'mg' ? 'Hivoaka' : 'Se déconnecter' }}<i>›</i></button></div>
      </template>

      <template v-else-if="screen === 'product' && selectedProduct">
        <section class="detail-product"><div class="detail-image" :class="`tone-${selectedProduct.color}`"><span class="detail-image-fallback">{{ selectedProduct.icon }}</span><img v-if="currentProductImage" :src="currentProductImage" :alt="currentTitle" @load="markImageLoaded" @error="hideBrokenImage"><span class="image-count">{{ selectedImageIndex + 1 }} / {{ selectedProduct.imageUrls?.length || 1 }}</span></div>
          <div v-if="(selectedProduct.imageUrls?.length || 0) > 1" class="detail-gallery"><button v-for="(image, index) in selectedProduct.imageUrls" :key="image" :class="{ active: selectedImageIndex === index }" @click="selectedImageIndex = index"><img :src="image" :alt="`${currentTitle} ${index + 1}`" @error="hideBrokenImage"></button></div>
          <p v-if="detailBusy" class="inline-state" role="status">{{ locale === 'mg' ? 'Eo am-pamakiana ny antsipiriany feno…' : 'Chargement des détails complets…' }}</p>
          <div v-if="selectedProduct.isDemo" class="demo-detail-tag">{{ copy.demo }}</div><div class="detail-heading"><h2>{{ currentTitle }}</h2><p v-if="selectedProduct.titleOriginal" class="original-title">{{ selectedProduct.titleOriginal }}</p><p v-if="selectedProduct.isDemo">🌐 {{ locale === 'mg' ? 'Ohatra nadika avy amin’ny sinoa' : 'Exemple traduit du chinois' }}</p><div class="rating-row" v-if="selectedProduct.isDemo"><strong>★ {{ selectedProduct.rating }}</strong><span>({{ selectedProduct.reviews }} avis)</span><span class="sold-count">{{ selectedProduct.sold }} ventes</span></div></div>
          <div class="source-price"><span class="china-flag">🇨🇳</span><div><small>{{ copy.sourcePrice }}</small><strong>¥ {{ currentProductPrice }}</strong><small v-if="!selectedProduct.isDemo && rmbToMga" class="product-price-mga">≈ {{ formatMgaPrice(currentProductPrice) }} Ar</small></div><span v-if="selectedProduct.isDemo" class="demo-price">{{ selectedProduct.priceMGAExample }} Ar*</span></div>
          <div v-if="selectedProduct.isDemo && selectedProduct.swatches.length" class="option-section"><div class="option-label"><strong>{{ copy.color }}</strong><span>{{ selectedProduct.variants[selectedColor] }}</span></div><div class="swatch-row"><button v-for="(swatch, index) in selectedProduct.swatches" :key="swatch" :class="{ selected: selectedColor === index }" :style="{ '--swatch': swatch }" :aria-label="selectedProduct.variants[index]" @click="selectedColor = index"></button></div></div>
          <div v-if="selectedProduct.skuVariants?.length" class="option-section live-variants"><div class="option-label"><strong>{{ locale === 'mg' ? 'Safidio ny karazany' : 'Variantes disponibles' }}</strong><span>{{ selectedProduct.skuVariants.length }}</span></div><div class="live-variant-list"><button v-for="(variant, index) in selectedProduct.skuVariants" :key="variant.id || index" :class="{ selected: selectedVariantIndex === index, unavailable: variant.stock === 0 }" :disabled="variant.stock === 0" @click="selectedVariantIndex = index"><img v-if="variant.image" :src="variant.image" :alt="variant.label" @error="hideBrokenImage"><span>{{ variant.label }}</span><small v-if="variant.price">¥ {{ variant.price }}</small><small v-if="variant.stock !== undefined">{{ locale === 'mg' ? 'Tahiry' : 'Stock' }}: {{ variant.stock }}</small></button></div></div>
          <div v-if="selectedProduct.attributeDetails?.length || selectedProduct.sellerName || selectedProduct.minimumOrder" class="product-facts"><h3>{{ locale === 'mg' ? 'Antsipirian’ny vokatra' : 'Informations produit' }}</h3><p v-if="selectedProduct.sellerName"><strong>{{ locale === 'mg' ? 'Mpivarotra' : 'Vendeur' }} :</strong> {{ selectedProduct.sellerName }}</p><p v-if="selectedProduct.brand"><strong>{{ locale === 'mg' ? 'Marika' : 'Marque' }} :</strong> {{ selectedProduct.brand }}</p><p v-if="selectedProduct.shippingFrom"><strong>{{ locale === 'mg' ? 'Alefa avy any' : 'Expédié depuis' }} :</strong> {{ selectedProduct.shippingFrom }}</p><p v-if="selectedProduct.minimumOrder"><strong>{{ locale === 'mg' ? 'Kaomandy farany ambany' : 'Commande minimale' }} :</strong> {{ selectedProduct.minimumOrder }}</p><p v-if="selectedProduct.stock !== undefined"><strong>{{ locale === 'mg' ? 'Tahiry' : 'Stock' }} :</strong> {{ selectedProduct.stock }}</p><ul v-if="selectedProduct.attributeDetails?.length"><li v-for="attribute in selectedProduct.attributeDetails" :key="attribute">{{ attribute }}</li></ul><a v-if="selectedProduct.sourceUrl" :href="selectedProduct.sourceUrl" target="_blank" rel="noopener noreferrer">{{ locale === 'mg' ? 'Hijery amin’ny mpamatsy' : 'Voir chez le fournisseur' }} ↗</a></div>
          <div v-if="selectedProduct.isDemo && selectedProduct.sizes.length > 1" class="option-section"><div class="option-label"><strong>{{ copy.size }}</strong><span>{{ selectedProduct.sizes[selectedSize] }}</span></div><div class="size-row"><button v-for="(size, index) in selectedProduct.sizes" :key="size" :class="{ selected: selectedSize === index }" @click="selectedSize = index">{{ size }}</button></div></div>
          <div class="quantity-row"><strong>{{ copy.qty }}</strong><div class="quantity-control"><button :disabled="quantity <= 1" @click="quantity = Math.max(1, quantity - 1)">−</button><span>{{ quantity }}</span><button @click="quantity = Math.min(99, quantity + 1)">+</button></div></div>
          <p class="detail-description">{{ locale === 'mg' ? selectedProduct.descriptionMg : selectedProduct.description }}</p>
          <p v-if="selectedProduct.isDemo" class="demo-footnote">* {{ copy.nonbinding }}</p>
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
      <button :class="{ active: tab === 'orders' }" @click="openTab('orders')"><span>⬡</span><small>{{ copy.orders }}</small></button>
      <button :class="{ active: tab === 'account' }" @click="openTab('account')"><span>♙</span><small>{{ copy.account }}</small></button>
    </nav>
    <div v-else-if="screen === 'product'" class="bottom-action"><div><small>{{ copy.sourcePrice }}</small><strong>¥ {{ currentProductPrice }}</strong></div><button class="primary-button" @click="screen = 'estimate'">{{ copy.calculate }} <span>→</span></button></div>
    <div v-else class="bottom-action estimate-bottom"><span class="demo-footer-note">{{ copy.nonbinding }}</span><button class="primary-button" @click="goBack">{{ copy.back }}</button></div>
    <Transition name="toast"><div v-if="toast" class="toast-message" role="status">{{ toast }}</div></Transition>
  </div>
</template>
