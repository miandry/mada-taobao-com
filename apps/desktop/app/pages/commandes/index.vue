<script setup lang="ts">
import type { Ord } from '~/composables/useOrderView';
const { locale, fr, nf, badge, cls, dt } = useOrderView();
const auth = useDesktopAuth();
function setLocale(v: 'fr' | 'mg') { locale.value = v; localStorage.setItem('mada-locale', v); document.documentElement.lang = v; }
useHead(() => ({ title: fr.value ? 'Mes commandes · MadaTaobao' : 'Ny kaomandiko · MadaTaobao' }));
const orders = ref<Ord[]>([]);
const loading = ref(true);
const error = ref('');
const filter = ref<'all' | 'pay' | 'run' | 'done'>('all');
const group = (o: Ord) => (o.status === 'DELIVERED' ? 'done' : ['AWAITING_PAYMENT', 'PENDING_QUOTE', 'QUOTED', 'DRAFT', 'PAYMENT_SUBMITTED'].includes(o.status) ? 'pay' : o.status === 'CANCELLED' ? 'done' : 'run');
const shown = computed(() => orders.value.filter((o) => filter.value === 'all' || group(o) === filter.value));
const chips = computed(() => [['all', fr.value ? 'Toutes' : 'Rehetra'], ['pay', fr.value ? 'À payer' : 'Handoa'], ['run', fr.value ? 'En cours' : 'Mandeha'], ['done', fr.value ? 'Terminées' : 'Vita']] as const);
async function load() {
  loading.value = true; error.value = '';
  try {
    const r = await $fetch<{ data?: Ord[] }>('/api/orders', { headers: { authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value } });
    orders.value = r.data ?? [];
  } catch (e: any) { error.value = e?.data?.message || (fr.value ? 'Impossible de charger les commandes.' : 'Tsy azo ny kaomandy.'); }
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
    <main class="page-width orders-page">
      <h1>{{ fr ? 'Mes commandes' : 'Ny kaomandiko' }}</h1>
      <p v-if="loading">…</p>
      <p v-else-if="!auth.signedIn.value"><NuxtLink to="/connexion">{{ fr ? 'Connectez-vous pour voir vos commandes.' : 'Midira hijery ny kaomandy.' }}</NuxtLink></p>
      <p v-else-if="error" class="order-err">{{ error }}</p>
      <p v-else-if="!orders.length">{{ fr ? 'Aucune commande.' : 'Tsy misy kaomandy.' }}</p>
      <template v-else>
        <div class="mo-chips"><button v-for="c in chips" :key="c[0]" type="button" class="mo-chip" :class="{ on: filter === c[0] }" @click="filter = c[0]">{{ c[1] }}</button></div>
        <article v-for="o in shown" :key="o.id" class="mo-card">
          <header class="mo-head"><span class="mo-num">{{ fr ? 'Commande n°' : 'Kaomandy n°' }} {{ o.orderNumber }}</span><span class="mo-status" :class="{ warn: cls(o) === 'bad' || group(o) === 'pay' }">{{ badge(o) }}</span></header>
          <div v-for="(i, k) in (o.items || []).slice(0, 2)" :key="k" class="mo-item">
            <span class="mo-thumb"><img v-if="i.image" :src="i.image" alt="" loading="lazy" /><template v-else>⬡</template></span>
            <span class="mo-info"><span class="mo-title-row"><b>{{ i.title }}</b><em v-if="i.unitPriceMga">{{ nf(Number(i.unitPriceMga)) }} Ar</em></span><small>{{ i.platform === 'ALIBABA_1688' ? '1688' : 'Taobao' }}</small></span>
            <span class="mo-qty">×{{ i.quantity }}</span>
          </div>
          <p v-if="(o.items || []).length > 2" class="mo-more">+ {{ (o.items || []).length - 2 }} {{ fr ? 'autre(s) article(s)' : 'entana hafa' }}</p>
          <p v-if="o.paymentRejectReason && o.status === 'AWAITING_PAYMENT'" class="mo-reject">{{ o.paymentRejectReason }}</p>
          <p class="mo-total"><span>{{ dt(o.placedAt) }} · {{ o.itemCount ?? (o.items || []).length }} {{ fr ? 'articles' : 'entana' }}</span><b>Total {{ nf(Number(o.totalMga || 0)) }} Ar</b></p>
          <footer class="mo-actions"><NuxtLink :to="`/commandes/${o.id}`">{{ fr ? 'Détails' : 'Antsipiriany' }}</NuxtLink></footer>
        </article>
      </template>
    </main>
  </div>
</template>
