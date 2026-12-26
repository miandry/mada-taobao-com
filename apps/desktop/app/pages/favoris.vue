<script setup lang="ts">
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const auth = useDesktopAuth();
const fav = useFavorites();
const fr = computed(() => locale.value === 'fr');
function setLocale(l: Locale) { locale.value = l; if (import.meta.client) localStorage.setItem('mada-locale', l); }
const fmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
function openItem(f: any) {
  const ch = f.platform === 'ALIBABA_1688' ? '1688' : 'taobao';
  navigateTo({ path: '/', query: { open: `${ch}:${f.externalProductId}` } });
}
onMounted(async () => {
  const s = localStorage.getItem('mada-locale'); if (s === 'fr' || s === 'mg') locale.value = s;
  await auth.restore(locale.value);
  await fav.load();
});
useSeoMeta({ title: () => fr.value ? 'Mes favoris — MadaTaobao' : 'Ny tiako — MadaTaobao' });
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
      <h1>{{ fr ? 'Mes favoris' : 'Ny tiako' }}</h1>
      <p v-if="!fav.favorites.value.length" class="mini-empty">{{ fr ? 'Aucun favori pour le moment.' : 'Tsy mbola misy tiana.' }}</p>
      <div class="mini-grid">
        <article v-for="f in fav.favorites.value" :key="f.platform + f.externalProductId" class="mini-card" @click="openItem(f)">
          <img v-if="f.image" :src="f.image" :alt="f.title" loading="lazy">
          <button type="button" class="mini-heart" :aria-label="fr ? 'Retirer des favoris' : 'Esorina amin’ny tiana'" aria-pressed="true" @click.stop="fav.toggle(f as any)"><span aria-hidden="true">♥</span></button>
          <div class="mi"><h3>{{ f.title }}</h3><b v-if="f.priceCny">¥{{ fmt.format(Number(f.priceCny)) }}</b></div>
        </article>
      </div>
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
