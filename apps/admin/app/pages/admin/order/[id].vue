<script setup lang="ts">
type ApiResult<T> = { success: boolean; data: T };

const locale = useState<'fr' | 'mg'>('mada-locale', () => 'fr');
const storefrontUrl = useRuntimeConfig().public.storefrontUrl as string;
const identifier = ref('');
const password = ref('');
const token = ref('');
const checking = ref(true);
let refreshPromise: Promise<string> | null = null;

async function renewAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = $fetch<ApiResult<{ accessToken: string }>>('/api/auth/refresh', {
      method: 'POST',
      headers: { 'x-locale': locale.value },
    })
      .then((result) => {
        token.value = result.data.accessToken;
        return result.data.accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function requestWithRefresh<T>(
  url: string,
  options: { method?: 'GET' | 'PATCH' | 'POST' | 'DELETE'; body?: unknown } = {},
): Promise<ApiResult<T>> {
  const send = (accessToken: string) =>
    $fetch<ApiResult<T>>(url, {
      ...options,
      headers: {
        authorization: `Bearer ${accessToken}`,
        'x-locale': locale.value,
      },
    });

  try {
    return await send(token.value);
  } catch (error: any) {
    if (error?.statusCode !== 401 && error?.status !== 401) {
      throw error;
    }

    try {
      const newToken = await renewAccessToken();
      return await send(newToken);
    } catch (refreshError) {
      token.value = '';
      throw refreshError;
    }
  }
}

type Item = { title: string; quantity: number; image?: string; platform?: string; sourceUrl?: string; sku?: string; externalProductId?: string; unitPriceCny?: number | string; unitPriceMga?: number | string };
const route = useRoute();
const order = ref<any>(null);
const busy = ref(false);
const message = ref('');
const proof = ref('');
const nf = (n: unknown) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(n || 0));
const dt = (s?: string) => (s ? new Date(s).toLocaleString('fr-FR') : '');
const who = (c: any) => (c ? [c.fullName || c.name, c.phone, c.email, c.address || c.city].filter(Boolean).join(' · ') : '');
async function load() {
  message.value = '';
  try {
    order.value = (await requestWithRefresh<any>(`/api/admin/orders/${encodeURIComponent(String(route.params.id))}`)).data;
    syncShip();
    if (order.value?.hasProof) {
      const blob = await $fetch<Blob>(`/api/admin/orders/${encodeURIComponent(String(route.params.id))}/payment-proof`, { responseType: 'blob', headers: { authorization: `Bearer ${token.value}`, 'x-locale': locale.value } });
      proof.value = URL.createObjectURL(blob);
    }
  } catch (e: any) { message.value = e?.statusCode === 404 || e?.status === 404 ? 'Commande introuvable.' : 'Chargement impossible.'; }
}
const sf = reactive({ c: '', n: '', r: '', for: '' });
function syncShip() { const o = order.value; if (o && sf.for !== o.id) { sf.for = o.id; sf.c = String(Number(o.shippingComplementMga || 0)); sf.n = o.shippingNote || ''; sf.r = o.shippingRealMga != null ? String(Number(o.shippingRealMga)) : ''; } }
async function saveShipping(reviewed: boolean) {
  busy.value = true; message.value = '';
  try {
    await requestWithRefresh(`/api/admin/orders/${order.value.id}/shipping`, { method: 'PATCH', body: { complementMga: Number(sf.c || 0), note: sf.n, reviewed, realMga: sf.r === '' ? null : Number(sf.r) } });
    sf.for = ''; await load(); syncShip(); message.value = 'Transport mis à jour.';
  } catch (e: any) { message.value = e?.data?.message || 'Action impossible.'; }
  finally { busy.value = false; }
}
async function signIn() {
  busy.value = true; message.value = '';
  try {
    const r = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = r.data.accessToken; password.value = ''; await load();
  } catch { message.value = 'Connexion refusée.'; } finally { busy.value = false; }
}
async function signOut() { try { await $fetch('/api/auth/logout', { method: 'POST', headers: { 'x-locale': locale.value } }); } finally { token.value = ''; order.value = null; } }
onMounted(async () => {
  try { await renewAccessToken(); } catch { token.value = ''; checking.value = false; return; }
  try { await load(); } catch (error: any) { if (error?.status === 401 || error?.statusCode === 401 || error?.response?.status === 401) token.value = ''; else message.value = error?.data?.message || 'Chargement impossible.'; }
  checking.value = false;
});
onBeforeUnmount(() => { if (proof.value) URL.revokeObjectURL(proof.value); });
useSeoMeta({ title: 'Détails commande · Administration' });
</script>

<template>
  <main class="sh-admin">
    <header class="sh-head"><a :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · Commande</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="sh-content">
      <div v-if="checking" class="adm-loader" role="status"><span class="adm-spin"></span><span>Chargement…</span></div>
      <template v-else-if="!token">
        <form class="sh-card sh-login" @submit.prevent="signIn"><h1>Connexion</h1>
          <label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label>
          <label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label>
          <p v-if="message" class="sh-msg error">{{ message }}</p>
          <button :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
      </template>
      <template v-else>
        <NuxtLink class="sh-back" to="/admin/orders">← Commandes</NuxtLink>
        <p v-if="message" class="sh-msg error" role="status">{{ message }}</p>
        <template v-if="order">
          <h1>{{ order.orderNumber }}</h1>
          <article class="sh-card">
            <h2>Commande</h2>
            <dl class="sh-kv">
              <dt>Statut</dt><dd>{{ order.status }}</dd>
              <dt>Date</dt><dd>{{ dt(order.placedAt) }}</dd>
              <dt>Client</dt><dd>{{ order.customer?.fullName || order.customer?.name || '—' }}</dd>
              <dt>Téléphone</dt><dd><a v-if="order.customer?.phone" :href="`tel:${order.customer.phone}`">{{ order.customer.phone }}</a><span v-else>—</span></dd>
              <dt>E-mail</dt><dd>{{ order.customer?.email || '—' }}</dd>
              <dt>Adresse</dt><dd>{{ [order.customer?.address, order.customer?.city].filter(Boolean).join(', ') || '—' }}</dd>
              <dt>Sous-total</dt><dd>{{ nf(order.subtotalCny) }} ¥</dd>
              <dt>Transport</dt><dd>{{ order.transportMode }} · {{ nf(order.shippingMga) }} Ar</dd>
              <dt>Total</dt><dd><b>{{ nf(order.totalMga) }} Ar</b></dd>
            </dl>
          </article>
          <article class="sh-card">
            <h2>Produits ({{ order.items?.length || 0 }})</h2>
            <div v-for="(it, i) in (order.items as Item[])" :key="i" class="sh-item">
              <img v-if="it.image" :src="it.image" :alt="it.title" loading="lazy" referrerpolicy="no-referrer">
              <div>
                <a v-if="it.sourceUrl" :href="it.sourceUrl" target="_blank" rel="noopener">{{ it.title }}</a><b v-else>{{ it.title }}</b>
                <small>{{ it.platform || '—' }}<template v-if="it.sku"> · SKU {{ it.sku }}</template><template v-if="it.externalProductId"> · ID {{ it.externalProductId }}</template></small>
                <small>{{ it.quantity }} × {{ nf(it.unitPriceCny) }} ¥ ({{ nf(it.unitPriceMga) }} Ar) = {{ nf(Number(it.unitPriceMga || 0) * it.quantity) }} Ar</small>
              </div>
            </div>
          </article>
          <article class="sh-card">
            <h2>Paiement</h2>
            <dl class="sh-kv">
              <dt>Statut</dt><dd>{{ order.paymentStatus }}</dd>
              <dt>Méthode</dt><dd>{{ order.paymentMethod || '—' }}</dd>
              <dt>Référence</dt><dd>{{ order.paymentReference || '—' }}</dd>
              <dt>Soumis le</dt><dd>{{ dt(order.paymentSubmittedAt) || '—' }}</dd>
              <dt v-if="order.paymentRejectReason">Motif refus</dt><dd v-if="order.paymentRejectReason">{{ order.paymentRejectReason }}</dd>
            </dl>
            <img v-if="proof" class="sh-proof" :src="proof" alt="Preuve de paiement">
          </article>
          <article v-if="order.shippingConfidence || order.shippingRawMga" class="sh-card">
            <h2>Transport</h2>
            <p style="margin:0 0 8px"><span :style="{ color: order.shippingNeedsReview ? '#a34532' : '#1a7545', fontWeight: 800 }">{{ order.shippingConfidence === 'ESTIMATED' ? 'Estimé' : 'Mesuré' }}{{ order.shippingNeedsReview ? ' · à vérifier' : ' · vérifié' }}</span> <span v-if="order.shippingRawMga" class="sh-intro">(brut {{ nf(order.shippingRawMga) }} Ar)</span></p>
            <div class="sh-grid"><label>Complément (Ar, ± )<input v-model="sf.c" type="number" step="any"></label><label>Note<input v-model="sf.n" maxlength="500"></label><label>Coût réel payé (Ar)<input v-model="sf.r" type="number" step="any" min="0"></label></div>
            <div class="sh-actions"><button :disabled="busy" @click="saveShipping(true)">Valider le transport</button></div>
          </article>
          <article v-if="order.history?.length" class="sh-card">
            <h2>Historique</h2>
            <ul class="sh-tl"><li v-for="(h, i) in order.history" :key="i"><b>{{ h.status }}</b> · {{ dt(h.at) }}</li></ul>
          </article>
        </template>
      </template>
    </section>
  </main>
</template>

<style scoped>
.sh-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.sh-head{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3ebe4}.sh-head a{font-weight:800;color:#17372e;text-decoration:none}.sh-head a span{color:#087f78}.sh-head>span{color:#718079;font-size:13px}.sh-head button{margin-left:auto;border:0;background:none;font-weight:700;cursor:pointer}.sh-content{width:min(820px,calc(100% - 28px));margin:32px auto 80px}.sh-search{width:100%;margin-top:14px;box-sizing:border-box}.sh-count{margin:8px 0 0;font-size:12px;color:#78877e}.sh-intro{color:#687a70;font-size:13px;line-height:1.6}.sh-card{margin-top:18px;padding:20px;background:#fff;border:1px solid #e1eae3;border-radius:14px}.sh-card h2{margin:0 0 14px;font-size:17px}.sh-card h2 small{color:#78877e;font-weight:500}.sh-login{max-width:420px;margin:0 auto;display:grid;gap:14px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#43584d}input{height:40px;padding:0 10px;border:1px solid #bdcec2;border-radius:8px;font:inherit}.sh-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.sh-card{min-width:0;overflow-wrap:anywhere}button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:800;cursor:pointer}button.danger{background:#a34532}button:disabled{opacity:.6}.sh-msg{padding:10px 12px;border-radius:8px;background:#effaf2;color:#1a7545;font-size:13px}.sh-msg.error{background:#fff4f0;color:#a34532}
.sh-check{display:flex;align-items:center;gap:8px;margin-top:12px}.sh-check input{height:auto}
button.off{background:#e3ebe4;color:#17372e}select{height:40px;border:1px solid #bdcec2;border-radius:8px;padding:0 8px;font:inherit}
.sh-back{display:inline-block;margin-bottom:6px;color:#087f78;font-weight:800;text-decoration:none}
.sh-kv{display:grid;grid-template-columns:150px 1fr;gap:6px 12px;margin:10px 0 0;font-size:14px}.sh-kv dt{color:#5a6e63;font-weight:700}.sh-kv dd{margin:0}
.sh-item{display:flex;gap:14px;padding:14px 0;border-top:1px solid #e3ebe4}.sh-item:first-of-type{border-top:0}
.sh-item img{width:84px;height:84px;object-fit:cover;border-radius:10px;background:#eef3ee;flex:none}
.sh-item div{min-width:0}.sh-item a{color:#17372e;font-weight:800;text-decoration:none}.sh-item small{display:block;color:#5a6e63;margin-top:4px}
.sh-tl{list-style:none;margin:10px 0 0;padding:0}.sh-tl li{padding:6px 0 6px 16px;border-left:3px solid #bfd8cc;font-size:14px}
.sh-proof{max-width:100%;border-radius:10px;margin-top:10px}
@media(max-width:560px){.sh-kv{grid-template-columns:1fr}.sh-head{padding:0 14px;gap:10px}}
</style>
