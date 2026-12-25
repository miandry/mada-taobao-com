<script setup lang="ts">
type Setting = { method: string; enabled: boolean; phone: string; accountName: string; instructions: string };
type ApiResult<T> = { success: boolean; data: T };

const locale = useState<'fr' | 'mg'>('mada-locale', () => 'fr');
const storefrontUrl = useRuntimeConfig().public.storefrontUrl as string;
const identifier = ref('');
const password = ref('');
const token = ref('');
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

type Ord = { id: string; orderNumber: string; status: string; paymentStatus: string; paymentReference?: string; paymentMethod?: string; paymentSubmittedAt?: string; hasProof?: boolean; totalMga?: number | string; customer?: any; items?: { title: string; quantity: number }[]; shippingConfidence?: string; shippingNeedsReview?: boolean; shippingRawMga?: number | string; shippingComplementMga?: number | string; shippingNote?: string; shippingRealMga?: number | string | null };
const rows = ref<Ord[]>([]);
const tab = ref<'pending' | 'all'>('pending');
const busy = ref(false);
const message = ref('');
const isError = ref(false);
const proofs = ref<Record<string, string>>({});
const shipForm = reactive<Record<string, { c: string; n: string }>>({});
const sf = (o: Ord) => (shipForm[o.id] ??= { c: String(Number(o.shippingComplementMga || 0)), n: o.shippingNote || '', r: o.shippingRealMga != null ? String(Number(o.shippingRealMga)) : '' });
async function saveShipping(o: Ord, reviewed: boolean) {
  const f = sf(o); busy.value = true; note('');
  try {
    await requestWithRefresh(`/api/admin/orders/${o.id}/shipping`, { method: 'PATCH', body: { complementMga: Number(f.c || 0), note: f.n, reviewed, realMga: f.r === '' ? null : Number(f.r) } });
    delete shipForm[o.id]; note('Transport mis à jour.'); await load();
  } catch (e: any) { note(e?.data?.message || 'Action impossible.', true); }
  finally { busy.value = false; }
}
const STEPS: [string, string][] = [['PURCHASING', 'Achat produit en Chine'], ['SHIPPED_TO_MG', 'Produit en route vers Mada'], ['AT_MG_WAREHOUSE', 'Arrivée du produit'], ['OUT_FOR_DELIVERY', 'Livraison'], ['DELIVERED', 'Réception']];
function note(t: string, e = false) { message.value = t; isError.value = e; }
const nf = (n: any) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(n || 0));
const who = (c: any) => (c ? [c.fullName || c.name, c.phone, c.email].filter(Boolean).join(' · ') : '');
async function load() {
  const r = await requestWithRefresh<Ord[]>(`/api/admin/orders?status=${tab.value}`);
  rows.value = r.data ?? [];
}
async function setTab(t: 'pending' | 'all') { tab.value = t; try { await load(); } catch (e: any) { note(e?.data?.message || 'Chargement impossible.', true); } }
async function showProof(o: Ord) {
  if (proofs.value[o.id]) { delete proofs.value[o.id]; return; }
  try {
    const blob = await $fetch<Blob>(`/api/admin/orders/${o.id}/payment-proof`, { responseType: 'blob', headers: { authorization: `Bearer ${token.value}`, 'x-locale': locale.value } });
    proofs.value[o.id] = URL.createObjectURL(blob);
  } catch (e: any) { note('Capture introuvable.', true); }
}
async function act(o: Ord, action: 'validate' | 'reject' | 'status', value?: string) {
  let body: any;
  if (action === 'reject') { const reason = prompt('Motif du refus (visible par le client) :'); if (!reason) return; body = { reason }; }
  if (action === 'validate' && !confirm(`Valider le paiement de ${o.orderNumber} ?`)) return;
  if (action === 'status') body = { status: value };
  busy.value = true; note('');
  try {
    await requestWithRefresh(`/api/admin/orders/${o.id}/${action}`, { method: action === 'status' ? 'PATCH' : 'POST', body });
    note(action === 'validate' ? 'Paiement validé.' : action === 'reject' ? 'Paiement refusé.' : 'Statut mis à jour.');
    await load();
  } catch (e: any) { note(e?.data?.message || 'Action impossible.', true); }
  finally { busy.value = false; }
}
async function signIn() {
  busy.value = true; note('');
  try {
    const result = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = result.data.accessToken; password.value = '';
    await load();
  } catch (error: any) { token.value = ''; note(error?.data?.message || 'Connexion refusée. Utilisez un compte administrateur.', true); }
  finally { busy.value = false; }
}
async function signOut() {
  try { await $fetch('/api/auth/logout', { method: 'POST', headers: { 'x-locale': locale.value } }); } catch {}
  token.value = ''; rows.value = [];
}
onMounted(async () => { try { await renewAccessToken(); await load(); } catch { token.value = ''; } });
useSeoMeta({ title: 'Administration · Commandes' });
</script>

<template>
  <main class="sh-admin">
    <header class="sh-head"><a :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · Commandes</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="sh-content">
      <template v-if="!token">
        <form class="sh-card sh-login" @submit.prevent="signIn"><h1>Connexion</h1>
          <label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label>
          <label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label>
          <button :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
      </template>
      <template v-else>
        <h1>Paiements à valider</h1>
        <div class="sh-actions"><button :class="{ off: tab !== 'pending' }" @click="setTab('pending')">En attente</button><button :class="{ off: tab !== 'all' }" @click="setTab('all')">Toutes</button></div>
        <p v-if="message" class="sh-msg" :class="{ error: isError }" role="status">{{ message }}</p>
        <p v-if="!rows.length" class="sh-intro">Aucune commande.</p>
        <article v-for="o in rows" :key="o.id" class="sh-card">
          <h2>{{ o.orderNumber }} <small>· {{ nf(o.totalMga) }} Ar · {{ o.status }}</small></h2>
          <p class="sh-intro">{{ who(o.customer) }} · <NuxtLink :to="`/admin/order/${o.id}`">Détails →</NuxtLink></p>
          <p v-for="(it, i) in (o.items || []).slice(0, 4)" :key="i" class="sh-intro" style="margin:2px 0">{{ it.title.slice(0, 80) }} × {{ it.quantity }}</p>
          <p v-if="o.paymentReference"><b>Réf. :</b> {{ o.paymentReference }} <span v-if="o.paymentMethod">· {{ o.paymentMethod }}</span></p>
          <div v-if="o.shippingConfidence" style="margin:8px 0;padding:10px;border:1px solid #e1eae3;border-radius:8px">
            <p style="margin:0 0 6px"><b>Transport :</b> <span :style="{ color: o.shippingNeedsReview ? '#a34532' : '#1a7545', fontWeight: 800 }">{{ o.shippingConfidence === 'ESTIMATED' ? 'Estimé' : 'Mesuré' }}{{ o.shippingNeedsReview ? ' · à vérifier' : ' · vérifié' }}</span> <span v-if="o.shippingRawMga" class="sh-intro">(brut {{ nf(o.shippingRawMga) }} Ar)</span></p>
            <div class="sh-grid"><label>Complément (Ar, ± )<input v-model="sf(o).c" type="number" step="any"></label><label>Note<input v-model="sf(o).n" maxlength="500"></label><label>Coût réel payé (Ar)<input v-model="sf(o).r" type="number" step="any" min="0"></label></div>
            <div class="sh-actions"><button :disabled="busy" @click="saveShipping(o, true)">Valider le transport</button></div>
          </div>
          <img v-if="proofs[o.id]" :src="proofs[o.id]" alt="Preuve" style="max-width:100%;max-height:420px;border-radius:8px;margin:8px 0">
          <div class="sh-actions">
            <button v-if="o.hasProof" class="off" @click="showProof(o)">{{ proofs[o.id] ? 'Masquer la capture' : 'Voir la capture' }}</button>
            <template v-if="o.status === 'PAYMENT_SUBMITTED'">
              <button :disabled="busy" @click="act(o, 'validate')">Valider</button>
              <button :disabled="busy" class="danger" @click="act(o, 'reject')">Refuser</button>
            </template>
          </div>
          <label v-if="o.paymentStatus === 'PAID'" style="margin-top:12px">Statut de la commande
            <select :value="o.status" :disabled="busy" @change="act(o, 'status', ($event.target as HTMLSelectElement).value)"><option v-for="s in STEPS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select>
          </label>
        </article>
      </template>
    </section>
  </main>
</template>

<style scoped>
.sh-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.sh-head{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3ebe4}.sh-head a{font-weight:800;color:#17372e;text-decoration:none}.sh-head a span{color:#087f78}.sh-head>span{color:#718079;font-size:13px}.sh-head button{margin-left:auto;border:0;background:none;font-weight:700;cursor:pointer}.sh-content{width:min(820px,calc(100% - 28px));margin:32px auto 80px}.sh-search{width:100%;margin-top:14px;box-sizing:border-box}.sh-count{margin:8px 0 0;font-size:12px;color:#78877e}.sh-intro{color:#687a70;font-size:13px;line-height:1.6}.sh-card{margin-top:18px;padding:20px;background:#fff;border:1px solid #e1eae3;border-radius:14px}.sh-card h2{margin:0 0 14px;font-size:17px}.sh-card h2 small{color:#78877e;font-weight:500}.sh-login{max-width:420px;margin:0 auto;display:grid;gap:14px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#43584d}input{height:40px;padding:0 10px;border:1px solid #bdcec2;border-radius:8px;font:inherit}.sh-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.sh-card{min-width:0;overflow-wrap:anywhere}button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:800;cursor:pointer}button.danger{background:#a34532}button:disabled{opacity:.6}.sh-msg{padding:10px 12px;border-radius:8px;background:#effaf2;color:#1a7545;font-size:13px}.sh-msg.error{background:#fff4f0;color:#a34532}
.sh-check{display:flex;align-items:center;gap:8px;margin-top:12px}.sh-check input{height:auto}
button.off{background:#e3ebe4;color:#17372e}select{height:40px;border:1px solid #bdcec2;border-radius:8px;padding:0 8px;font:inherit}
</style>
