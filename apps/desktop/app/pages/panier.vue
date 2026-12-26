<script setup lang="ts">
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const cart = useCart();
const { data: exchangeRateResponse } = await useFetch<{ data?: { effectiveRate?: string } | null }>('/api/exchange-rate', { key: 'exchange-rate' });
const rmbToMga = computed(() => Number(exchangeRateResponse.value?.data?.effectiveRate) || null);
const fr = computed(() => locale.value === 'fr');

useHead(() => ({ title: fr.value ? 'Panier · MadaTaobao' : 'Harona · MadaTaobao' }));

function setLocale(value: Locale) {
  locale.value = value;
  localStorage.setItem('mada-locale', value);
  document.documentElement.lang = value;
}
const cny = (cents: number) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
function mga(cents: number) {
  if (!rmbToMga.value || !cents) return '';
  return new Intl.NumberFormat(fr.value ? 'fr-FR' : 'mg-MG', { maximumFractionDigits: 0 }).format(Math.round((cents * rmbToMga.value) / 100));
}
function setQuantity(key: string, value: unknown, min = 1) {
  const quantity = Math.trunc(Number(value));
  cart.setQuantity(key, Number.isFinite(quantity) ? Math.max(min, quantity) : min);
}
const selected = ref<string[]>([]);
const selLines = computed(() => cart.lines.value.filter((l) => selected.value.includes(l.key)));
const selCents = computed(() => selLines.value.reduce((t, l) => t + cart.lineTotalCents(l), 0));
const allSelected = computed(() => cart.lines.value.length > 0 && selLines.value.length === cart.lines.value.length);
function toggleAll() { selected.value = allSelected.value ? [] : cart.lines.value.map((l) => l.key); }
function toggle(key: string) { selected.value = selected.value.includes(key) ? selected.value.filter((k) => k !== key) : [...selected.value, key]; }
function startOrder() {
  if (!selLines.value.length) return;
  sessionStorage.setItem('mada-order-keys', JSON.stringify(selected.value));
  navigateTo('/commande');
}
function hideBrokenImage(event: Event) { (event.target as HTMLImageElement).style.display = 'none'; }

onMounted(() => {
  cart.load();
  selected.value = cart.lines.value.map((l) => l.key);
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
});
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
          <div class="language-switch" role="group" :aria-label="fr ? 'Choisir la langue' : 'Hisafidy fiteny'">
            <button type="button" :class="{ active: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>

    <main class="page-width cart-main">
      <NuxtLink class="cart-back" to="/#catalog">← {{ fr ? 'Continuer mes achats' : 'Hanohy hividy' }}</NuxtLink>
      <h1>{{ fr ? 'Mon panier' : 'Ny haronako' }}</h1>
      <p v-if="cart.lines.value.length" class="cart-sub">{{ fr ? `${cart.count.value} article${cart.count.value > 1 ? 's' : ''} · ${cart.lines.value.length} produit${cart.lines.value.length > 1 ? 's' : ''}` : `Entana ${cart.count.value} · vokatra ${cart.lines.value.length}` }}</p>

      <section v-if="!cart.lines.value.length" class="cart-empty-state">
        <span aria-hidden="true">🛒</span>
        <h2>{{ fr ? 'Votre panier est vide' : 'Foana ny haronanao' }}</h2>
        <p>{{ fr ? 'Recherchez un produit sur Taobao ou 1688, puis cliquez sur « Ajouter au panier ».' : 'Mitadiava vokatra ao amin’ny Taobao na 1688, dia tsindrio « Ampidiro ao anaty harona ».' }}</p>
        <NuxtLink class="button button-primary" to="/#search">{{ fr ? 'Rechercher un produit' : 'Hitady vokatra' }}</NuxtLink>
      </section>

      <div v-else class="cart-layout">
        <section class="cart-lines" :aria-label="fr ? 'Articles du panier' : 'Entana ao anaty harona'">
          <label class="cart-select-all"><input type="checkbox" :checked="allSelected" @change="toggleAll"> {{ fr ? 'Tout sélectionner' : 'Fidio daholo' }} ({{ selLines.length }}/{{ cart.lines.value.length }})</label>
          <article v-for="line in cart.lines.value" :key="line.key" class="cart-item">
            <label class="cart-check-hit"><input class="cart-check" type="checkbox" :checked="selected.includes(line.key)" :aria-label="fr ? 'Sélectionner' : 'Fidio'" @change="toggle(line.key)"></label>
            <div class="cart-item-image"><span aria-hidden="true">📦</span><img v-if="line.image" :src="line.image" :alt="line.title" loading="lazy" @error="hideBrokenImage"></div>
            <div class="cart-item-info">
              <p class="cart-item-platform">{{ line.platform === '1688' ? '1688' : 'Taobao' }}</p>
              <h3>{{ line.title }}</h3>
              <p v-if="line.skuLabel" class="cart-item-sku">{{ line.skuLabel }}</p>
              <p class="cart-item-unit">¥{{ cny(toCents(line.unitPriceCny) ?? 0) }} {{ fr ? '/ pièce' : '/ iray' }}<span v-if="line.minOrder && line.minOrder > 1"> · {{ fr ? 'minimum' : 'farafahakeliny' }} {{ line.minOrder }}</span></p>
              <div class="cart-item-actions">
                <div class="stepper">
                  <button type="button" :disabled="line.quantity <= (line.minOrder || 1)" :aria-label="fr ? 'Diminuer' : 'Ahena'" @click="cart.setQuantity(line.key, line.quantity - 1)">−</button>
                  <input :value="line.quantity" type="number" inputmode="numeric" :min="line.minOrder || 1" :max="cart.maxQuantity" :aria-label="fr ? 'Quantité' : 'Isa'" @change="setQuantity(line.key, ($event.target as HTMLInputElement).value, line.minOrder || 1)">
                  <button type="button" :disabled="line.quantity >= cart.maxQuantity" :aria-label="fr ? 'Augmenter' : 'Ampitomboina'" @click="cart.setQuantity(line.key, line.quantity + 1)">+</button>
                </div>
                <button type="button" class="cart-item-remove" @click="cart.remove(line.key)">{{ fr ? 'Retirer' : 'Esory' }}</button>
                <a v-if="line.sourceUrl" class="cart-item-source" :href="line.sourceUrl" target="_blank" rel="noopener noreferrer">{{ fr ? 'Page fournisseur' : 'Pejin’ny mpamatsy' }} ↗</a>
              </div>
            </div>
            <div class="cart-item-total"><strong>¥{{ cny(cart.lineTotalCents(line)) }}</strong><small v-if="mga(cart.lineTotalCents(line))">≈ {{ mga(cart.lineTotalCents(line)) }} Ar</small></div>
          </article>
        </section>

        <aside class="cart-summary-card">
          <h2>{{ fr ? 'Récapitulatif' : 'Famintinana' }}</h2>
          <div class="cart-summary-row"><span>{{ fr ? 'Sous-total' : 'Totaliny' }}</span><strong>¥{{ cny(cart.subtotalCents.value) }}</strong></div>
          <div v-if="mga(cart.subtotalCents.value)" class="cart-summary-row"><span>{{ fr ? 'Estimation en Ariary' : 'Tombana amin’ny Ariary' }}</span><strong>≈ {{ mga(cart.subtotalCents.value) }} Ar</strong></div>
          <p class="cart-summary-note">ⓘ {{ fr ? 'Prix indicatifs, vérifiés avant commande. Frais de service et livraison non inclus.' : 'Vidiny tombana ihany, hojerena alohan’ny kaomandy. Tsy tafiditra ny saran’ny serivisy sy ny fandefasana.' }}</p>
          <div class="cart-summary-row"><span>{{ fr ? 'Sélection' : 'Voafidy' }}</span><strong>¥{{ cny(selCents) }}</strong></div>
          <button type="button" class="button button-primary cart-order" :disabled="!selLines.length" @click="startOrder">{{ fr ? 'Commander' : 'Hanafatra' }} ({{ selLines.length }})</button>
          <p class="cart-device">{{ fr ? 'Panier enregistré dans ce navigateur uniquement.' : 'Voatahiry amin’ity navigateur ity ihany ny harona.' }}</p>
        </aside>
      </div>
    </main>
  </div>
</template>
