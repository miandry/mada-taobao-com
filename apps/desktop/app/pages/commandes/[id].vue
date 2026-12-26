<script setup lang="ts">
import type { Ord } from '~/composables/useOrderView';
const { locale, fr, nf, badge, detail, dt, itemLink } = useOrderView();
const auth = useDesktopAuth();
function setLocale(v: 'fr' | 'mg') { locale.value = v; localStorage.setItem('mada-locale', v); document.documentElement.lang = v; }
const route = useRoute();
useHead(() => ({ title: fr.value ? 'Commande · MadaTaobao' : 'Kaomandy · MadaTaobao' }));
const order = ref<Ord | null>(null);
const loading = ref(true);
const error = ref('');
const rows = computed(() => (order.value ? detail(order.value) : []));
async function load() {
  loading.value = true; error.value = '';
  try {
    const r = await $fetch<{ data?: Ord }>(`/api/orders/${route.params.id}`, { headers: { authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value } });
    order.value = r.data ?? null;
    if (!order.value) error.value = fr.value ? 'Commande introuvable.' : 'Tsy hita ny kaomandy.';
  } catch (e: any) { error.value = e?.data?.message || (fr.value ? 'Impossible de charger la commande.' : 'Tsy azo ny kaomandy.'); }
  finally { loading.value = false; }
}
onMounted(async () => {
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
  await auth.restore(locale.value);
  if (auth.signedIn.value) await load(); else loading.value = false;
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
          <div class="language-switch" role="group">
            <button type="button" :class="{ active: locale === 'fr' }" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>
    <main class="page-width orders-page od-page">
      <NuxtLink to="/commandes" class="od-back">← {{ fr ? 'Mes commandes' : 'Ny kaomandiko' }}</NuxtLink>
      <p v-if="loading">…</p>
      <p v-else-if="!auth.signedIn.value"><NuxtLink to="/connexion">{{ fr ? 'Connectez-vous pour voir cette commande.' : 'Midira hijery ity kaomandy ity.' }}</NuxtLink></p>
      <p v-else-if="error" class="order-err">{{ error }}</p>
      <template v-else-if="order">
        <div class="od-head"><small>{{ fr ? 'Commande n°' : 'Kaomandy n°' }} {{ order.orderNumber }}</small><span class="mo-status">{{ badge(order) }}</span><span>{{ dt(order.placedAt) }} · {{ nf(Number(order.totalMga || 0)) }} Ar</span></div>
        <h3>{{ fr ? 'Suivi de la commande' : 'Fanaraha-maso' }}</h3>
        <p v-if="order.status === 'CANCELLED'" class="mo-reject">{{ fr ? 'Cette commande est annulée.' : 'Nofoanana ity kaomandy ity.' }}</p>
        <ol class="od-timeline2">
          <li v-for="(r, k) in rows" :key="k" :class="{ done: r.done, current: r.cur }"><span class="dot">{{ r.done ? '✓' : '' }}</span><div><strong>{{ r.l }}</strong><small v-if="r.at">{{ dt(r.at) }}</small><small v-if="r.note">{{ r.note }}</small></div></li>
        </ol>
        <h3>{{ fr ? 'Articles' : 'Entana' }} ({{ (order.items || []).length }})</h3>
        <ul class="od-cards">
          <li v-for="(i, k) in order.items || []" :key="k">
            <component :is="itemLink(i) ? 'NuxtLink' : 'div'" :to="itemLink(i) || undefined" class="od-card">
              <span class="mo-thumb big"><img v-if="i.image" :src="i.image" alt="" loading="lazy" /><template v-else>📦</template></span>
              <span class="mo-info"><b>{{ i.title }}</b><small v-if="i.sku">{{ i.sku }}</small><small>{{ i.platform === 'ALIBABA_1688' ? '1688' : 'Taobao' }} · ×{{ i.quantity }}</small></span>
              <span class="od-price"><template v-if="i.unitPriceMga">{{ nf(Number(i.unitPriceMga)) }} Ar</template></span>
            </component>
          </li>
        </ul>
        <p v-if="order.paymentReference" class="od-ref">{{ fr ? 'Référence de paiement' : 'Tsiahy fandoavana' }} : <b>{{ order.paymentReference }}</b><template v-if="order.paymentMethod"> · {{ order.paymentMethod }}</template></p>
        <p v-if="order.paymentRejectReason" class="mo-reject">{{ order.paymentRejectReason }}</p>
      </template>
    </main>
  </div>
</template>
