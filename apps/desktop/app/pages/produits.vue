<script setup lang="ts">
type Locale = 'fr' | 'mg';
type SavedItem = { id: string; title: string; titleFr?: string; externalProductId?: string; priceCny: string; sourcePlatform: string; sourceUrl: string | null; image: { storageUrl: string } | null };
const locale = useState<Locale>('mada-locale', () => 'fr');
const auth = useDesktopAuth();
const fr = computed(() => locale.value === 'fr');
function setLocale(l: Locale) { locale.value = l; if (import.meta.client) localStorage.setItem('mada-locale', l); }
const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const items = ref<SavedItem[]>([]);
const page = ref(0), pageCount = ref(1), busy = ref(false), search = ref('');
const savedChannel = (i: SavedItem) => (i.sourcePlatform === 'ALIBABA_1688' || i.sourcePlatform === '1688') ? '1688' : 'taobao';
async function translate(list: SavedItem[]) {
  const todo = list.filter(i => i.externalProductId && !i.titleFr);
  const worker = async () => {
    while (todo.length) {
      const it = todo.shift()!;
      try {
        const r = await $fetch<{ title: string | null }>('/api/products/title-fr', { method: 'POST', body: { channel: savedChannel(it), id: it.externalProductId } });
        if (r?.title) { const t = items.value.find(x => x.id === it.id); if (t) t.titleFr = r.title; }
      } catch { /* ignore */ }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
async function load(reset = false) {
  if (busy.value) return;
  busy.value = true;
  try {
    if (reset) { items.value = []; page.value = 0; pageCount.value = 1; }
    const res = await $fetch<any>('/api/saved-products', { query: { page: page.value + 1, pageSize: 24, search: search.value || undefined } });
    const got: SavedItem[] = res?.data?.items ?? [];
    items.value = [...items.value, ...got];
    page.value += 1;
    pageCount.value = res?.data?.pagination?.pageCount ?? 1;
    translate(got);
  } catch { /* ignore */ } finally { busy.value = false; }
}
function openItem(i: SavedItem) {
  navigateTo({ path: '/', query: { open: `${savedChannel(i)}:${i.externalProductId || i.id}` } });
}
onMounted(async () => {
  const s = localStorage.getItem('mada-locale'); if (s === 'fr' || s === 'mg') locale.value = s;
  await auth.restore(locale.value);
  await load(true);
});
useSeoMeta({ title: () => fr.value ? 'Produits — MadaTaobao' : 'Vokatra — MadaTaobao' });
</script>

<template>
  <div class="cart-page">
    <header class="site-header">
      <div class="header-inner page-width">
        <NuxtLink class="brand" to="/" aria-label="MadaTaobao accueil">
          <span class="brand-mark"><span></span><span></span><span></span></span>
          <span class="brand-word">mada<span>taobao</span></span>
        </NuxtLink>
        <div class="header-actions">
          <HeaderAccount :locale="locale" />
          <div class="language-switch" role="group">
            <button type="button" :class="{ active: locale === 'fr' }" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>
    <main class="page-width orders-page">
      <h1>{{ fr ? 'Produits' : 'Vokatra' }}</h1>
      <form class="mini-bar" @submit.prevent="load(true)">
        <input v-model="search" type="search" :placeholder="fr ? 'Rechercher dans les produits…' : 'Karohy…'">
        <button class="button button-primary" type="submit">{{ fr ? 'Rechercher' : 'Hikaroka' }}</button>
      </form>
      <p v-if="!items.length && !busy" class="mini-empty">{{ fr ? 'Aucun produit.' : 'Tsy misy vokatra.' }}</p>
      <div class="mini-grid">
        <article v-for="i in items" :key="i.id" class="mini-card" @click="openItem(i)">
          <img v-if="i.image?.storageUrl" :src="i.image.storageUrl" :alt="i.title" loading="lazy">
          <div class="mi"><h3>{{ i.titleFr || i.title }}</h3><b>¥{{ fmt.format(Number(i.priceCny)) }}</b></div>
        </article>
      </div>
      <button v-if="page < pageCount" type="button" class="button button-outline mini-more" :disabled="busy" @click="load()">{{ busy ? '…' : (fr ? 'Charger plus' : 'Hampiseho') }}</button>
    </main>
  </div>
</template>

<style scoped>
.mini-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px;margin-top:18px}
.mini-card{position:relative;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden;cursor:pointer;display:flex;flex-direction:column}
.mini-card img{width:100%;aspect-ratio:1/1;object-fit:cover;background:var(--surface-sage)}
.mini-card .mi{padding:10px;display:grid;gap:6px}
.mini-card h3{font-size:.85rem;line-height:1.3;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mini-card b{color:var(--accent)}
.mini-heart{position:absolute;top:8px;right:8px;width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.9);font-size:1.1rem;cursor:pointer;color:var(--accent)}
.mini-bar{display:flex;gap:8px;margin-top:14px}
.mini-bar input{flex:1;padding:10px 12px;border:1px solid var(--line-strong);border-radius:10px}
.mini-more{display:block;margin:20px auto}
.mini-empty{margin-top:24px;color:var(--text-tertiary)}
</style>
