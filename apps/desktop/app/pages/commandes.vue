<script setup lang="ts">
type Locale = 'fr' | 'mg';
type Ord = { id: string; orderNumber: string; status: string; paymentStatus: string; paymentReference?: string; paymentMethod?: string; paymentSubmittedAt?: string; paymentRejectReason?: string; hasProof?: boolean; totalMga?: number | string; placedAt?: string; itemCount?: number; items?: { title: string; quantity: number; image?: string | null; platform?: string; sourceUrl?: string; sku?: string | null; externalProductId?: string | null; unitPriceCny?: string; unitPriceMga?: string }[]; history?: { status: string; at: string }[] };

const locale = useState<Locale>('mada-locale', () => 'fr');
const fr = computed(() => locale.value === 'fr');
const auth = useDesktopAuth();
useHead(() => ({ title: fr.value ? 'Mes commandes · MadaTaobao' : 'Ny kaomandiko · MadaTaobao' }));

const orders = ref<Ord[]>([]);
const loading = ref(true);
const error = ref('');
const nf = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n);

const STEPS = ['PURCHASING', 'SHIPPED_TO_MG', 'AT_MG_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const stepLabels = computed(() => fr.value
  ? ['Achat produit en Chine', 'Produit en route vers Mada', 'Arrivée du produit', 'Livraison', 'Réception']
  : ['Fividianana any Sina', 'Eny an-dalana', 'Tonga ny entana', 'Fanaterana', 'Fandraisana']);
function badge(o: Ord) {
  if (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT') return fr.value ? 'Paiement refusé' : 'Nolavina ny fandoavana';
  if (o.status === 'PAYMENT_SUBMITTED') return fr.value ? 'En attente de validation' : 'Miandry fankatoavana';
  const i = STEPS.indexOf(o.status);
  if (i >= 0) return stepLabels.value[i];
  if (o.status === 'CANCELLED') return fr.value ? 'Annulée' : 'Foana';
  return fr.value ? 'En attente de paiement' : 'Miandry fandoavana';
}
const cls = (o: Ord) => (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT' ? 'bad' : STEPS.includes(o.status) ? 'ok' : '');
const stepIdx = (o: Ord) => STEPS.indexOf(o.status);
const open = ref<string>('');
const at = (o: Ord, st: string) => { const h = (o.history || []).filter((x) => x.status === st); return h.length ? h[h.length - 1].at : ''; };
function detail(o: Ord) {
  const idx = stepIdx(o); const paid = o.paymentStatus === 'PAID'; const sub = !!o.paymentSubmittedAt || o.status === 'PAYMENT_SUBMITTED' || paid;
  const rows: { l: string; done: boolean; cur: boolean; at?: string; note?: string }[] = [
    { l: fr.value ? 'Commande passée' : 'Voaray ny kaomandy', done: true, cur: false, at: o.placedAt },
    { l: fr.value ? 'Preuve de paiement envoyée' : 'Alefa ny porofo fandoavana', done: sub, cur: false, at: o.paymentSubmittedAt },
    { l: fr.value ? 'Paiement validé' : 'Voamarina ny fandoavana', done: paid, cur: o.status === 'PAYMENT_SUBMITTED', note: o.status === 'PAYMENT_SUBMITTED' ? (fr.value ? 'En attente de validation' : 'Miandry fankatoavana') : (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT' ? '✕ ' + o.paymentRejectReason : '') },
  ];
  STEPS.forEach((st, i) => rows.push({ l: stepLabels.value[i], done: paid && i < idx || (idx >= 0 && i < idx) || o.status === 'DELIVERED' && i === idx, cur: i === idx && o.status !== 'DELIVERED', at: at(o, st) }));
  return rows;
}
const dt = (v?: string) => (v ? new Date(v).toLocaleDateString(fr.value ? 'fr-FR' : 'fr-FR') : '');

async function load() {
  loading.value = true; error.value = '';
  try {
    const r = await $fetch<{ data?: Ord[] }>('/api/orders', { headers: { authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value } });
    orders.value = r.data ?? [];
  } catch (e: any) { error.value = e?.data?.message || (fr.value ? 'Impossible de charger les commandes.' : 'Tsy azo ny kaomandy.'); }
  finally { loading.value = false; }
}
function setLocale(v: Locale) { locale.value = v; localStorage.setItem('mada-locale', v); document.documentElement.lang = v; }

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
      <p v-else-if="!auth.signedIn.value">{{ fr ? 'Connectez-vous pour suivre vos commandes.' : 'Midira vao hanaraka ny kaomandinao.' }} <NuxtLink to="/connexion">{{ fr ? 'Connexion' : 'Hiditra' }}</NuxtLink></p>
      <p v-else-if="error" class="order-err">{{ error }}</p>
      <p v-else-if="!orders.length">{{ fr ? 'Aucune commande.' : 'Tsy misy kaomandy.' }}</p>
      <article v-for="o in orders" :key="o.id" class="ord-card">
        <div class="ord-head">
          <strong>{{ o.orderNumber }}</strong>
          <span class="ord-badge" :class="cls(o)">{{ badge(o) }}</span>
        </div>
        <p v-for="(it, i) in (o.items || []).slice(0, 3)" :key="i">{{ it.title.slice(0, 70) }} × {{ it.quantity }}</p>
        <p><small>{{ dt(o.placedAt) }}<template v-if="o.totalMga"> · {{ nf(Number(o.totalMga)) }} Ar</template></small></p>
        <p v-if="o.paymentRejectReason && o.status === 'AWAITING_PAYMENT'" class="order-err">{{ fr ? 'Motif du refus :' : 'Antony :' }} {{ o.paymentRejectReason }}</p>
        <button type="button" class="ord-more" @click="open = open === o.id ? '' : o.id">{{ open === o.id ? (fr ? 'Masquer le suivi' : 'Afeno') : (fr ? 'Voir le suivi détaillé' : 'Jereo ny fanarahana') }}</button>
        <ul v-if="open === o.id" class="ord-items">
          <li v-for="(it, i) in (o.items || [])" :key="i"><a :href="it.sourceUrl || undefined" target="_blank" rel="noopener" class="ord-item"><img v-if="it.image" :src="it.image" alt="" loading="lazy"><span v-else class="ord-noimg">📦</span><span class="ord-info"><strong>{{ it.title }}</strong><small v-if="it.sku">{{ it.sku }}</small><small>{{ it.platform === 'ALIBABA_1688' ? '1688' : 'Taobao' }} · × {{ it.quantity }}</small><b v-if="Number(it.unitPriceMga)">{{ nf(Number(it.unitPriceMga) * it.quantity) }} Ar</b></span></a></li>
        </ul>
        <ol v-if="open === o.id" class="ord-timeline ord-detail">
          <li v-for="(r, i) in detail(o)" :key="i" :class="{ done: r.done, cur: r.cur }">{{ r.l }}<small v-if="r.at"> · {{ dt(r.at) }}</small><small v-if="r.note"> — {{ r.note }}</small></li>
        </ol>
        <p v-if="open === o.id && o.paymentReference"><small>{{ fr ? 'Réf. paiement :' : 'Ref :' }} {{ o.paymentReference }}</small></p>
      </article>
    </main>
  </div>
</template>
