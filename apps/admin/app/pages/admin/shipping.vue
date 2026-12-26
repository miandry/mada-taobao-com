<script setup lang="ts">
type Tariff = { id: string; code: string; name: string; seaRateCnyPerM3: string; airRateMgaPerKg: string; defaultWeightKg: string; defaultVolumeM3: string; seaDaysMin: number; seaDaysMax: number; airDaysMin: number; airDaysMax: number; isDefault: boolean };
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

const rows = ref<Tariff[]>([]);
const search = ref('');
const filteredRows = computed(() => {
  const q = search.value.trim().toLowerCase();
  return q ? rows.value.filter((r) => `${r.name} ${r.code}`.toLowerCase().includes(q)) : rows.value;
});
const settings = reactive<Record<string, any>>({ marginMeasuredPct: '10', marginEstimatedPct: '25', volumetricKgPerM3: '167', minShippingMgaPerItem: '3000', minShippingMgaPerOrder: '10000' });
const setFields = [['marginMeasuredPct', 'Marge mesuré (%)'], ['marginEstimatedPct', 'Marge estimé (%)'], ['volumetricKgPerM3', 'Avion : kg par m³ volumétrique'], ['minShippingMgaPerItem', 'Minimum Ar / pièce'], ['minShippingMgaPerOrder', 'Minimum Ar / commande']] as const;
const calib = ref<any[]>([]);
async function loadCalib() { try { const r = await requestWithRefresh<any[]>('/api/admin/shipping-tariffs/calibration'); calib.value = r.data ?? []; } catch { calib.value = []; } }
async function loadSettings() { const r = await requestWithRefresh<Record<string, any>>('/api/admin/shipping-tariffs/settings'); Object.assign(settings, r.data ?? {}); }
async function saveSettings() {
  busy.value = true; note('');
  try {
    const body: Record<string, unknown> = {};
    for (const [k] of setFields) body[k] = Number(settings[k]);
    await requestWithRefresh('/api/admin/shipping-tariffs/settings', { method: 'PATCH', body });
    note('Paramètres de sécurité enregistrés.'); await loadSettings();
  } catch (error: any) { note(error?.data?.message || 'Enregistrement impossible.', true); }
  finally { busy.value = false; }
}
const busy = ref(false);
const message = ref('');
const isError = ref(false);
const draft = reactive({ code: '', name: '' });
const fields = [
  ['name', 'Nom'], ['seaRateCnyPerM3', 'Bateau CNY/m³'], ['airRateMgaPerKg', 'Avion Ar/kg'],
  ['defaultWeightKg', 'Poids défaut kg/pièce'], ['defaultVolumeM3', 'Volume défaut m³/pièce'],
] as const;

function note(text: string, error = false) { message.value = text; isError.value = error; }
async function loadRows() { const r = await requestWithRefresh<Tariff[]>('/api/admin/shipping-tariffs'); rows.value = r.data ?? []; }

async function signIn() {
  busy.value = true; note('');
  try {
    const result = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = result.data.accessToken; password.value = '';
    await loadRows(); await loadSettings();
  } catch (error: any) { token.value = ''; note(error?.data?.message || 'Connexion refusée. Utilisez un compte administrateur.', true); }
  finally { busy.value = false; }
}
async function save(row: Tariff) {
  busy.value = true; note('');
  try {
    const body: Record<string, unknown> = {};
    for (const [k] of fields) body[k] = (row as any)[k];
    await requestWithRefresh(`/api/admin/shipping-tariffs/${row.id}`, { method: 'PATCH', body });
    note(`Tarif « ${row.name} » enregistré.`); await loadRows();
  } catch (error: any) { note(error?.data?.message || 'Enregistrement impossible.', true); }
  finally { busy.value = false; }
}
async function add() {
  busy.value = true; note('');
  try {
    await requestWithRefresh('/api/admin/shipping-tariffs', { method: 'POST', body: { code: draft.code, name: draft.name } });
    draft.code = ''; draft.name = ''; note('Catégorie ajoutée.'); await loadRows();
  } catch (error: any) { note(error?.data?.message || 'Ajout impossible (code a-z, 0-9, - _).', true); }
  finally { busy.value = false; }
}
async function del(row: Tariff) {
  if (!confirm(`Supprimer « ${row.name} » ?`)) return;
  busy.value = true; note('');
  try { await requestWithRefresh(`/api/admin/shipping-tariffs/${row.id}`, { method: 'DELETE' }); note('Catégorie supprimée.'); await loadRows(); }
  catch (error: any) { note(error?.data?.message || 'Suppression impossible.', true); }
  finally { busy.value = false; }
}
async function signOut() {
  try { await $fetch('/api/auth/logout', { method: 'POST', headers: { 'x-locale': locale.value } }); } catch {}
  token.value = ''; rows.value = [];
}
onMounted(async () => {
  try { await renewAccessToken(); } catch { token.value = ''; checking.value = false; return; }
  try { await loadRows(); } catch (error: any) { if (error?.status === 401 || error?.statusCode === 401 || error?.response?.status === 401) token.value = ''; else note(error?.data?.message || 'Chargement des tarifs impossible.', true); }
  try { await loadSettings(); } catch { /* réglages optionnels */ }
  await loadCalib();
  checking.value = false;
});
useSeoMeta({ title: 'Administration · Tarifs transport' });
</script>

<template>
  <main class="sh-admin">
    <header class="sh-head"><a :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · Transport</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="sh-content">
      <div v-if="checking" class="adm-loader" role="status"><span class="adm-spin"></span><span>Chargement…</span></div>
      <template v-else-if="!token">
        <form class="sh-card sh-login" @submit.prevent="signIn"><h1>Connexion</h1>
          <label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label>
          <label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label>
          <button :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
      </template>
      <template v-else>
        <h1>Tarifs de transport par catégorie</h1>
        <p class="sh-intro">Bateau : CNY par m³ (converti en Ar au taux RMB). Avion : Ar par kg. Poids/volume par défaut = valeur par pièce quand le produit n’en a pas. La catégorie « Général » sert de repli.</p>
        <p v-if="message" class="sh-msg" :class="{ error: isError }" role="status">{{ message }}</p>
        <form class="sh-card" @submit.prevent="saveSettings"><h2>Sécurité des estimations</h2>
          <div class="sh-grid"><label v-for="[k, label] in setFields" :key="k">{{ label }}<input v-model="settings[k]" type="number" step="any" min="0"></label></div>
          <div class="sh-actions"><button :disabled="busy">Enregistrer</button></div></form>
        <input v-model="search" class="sh-search" type="search" placeholder="Rechercher une catégorie (nom ou code)…" aria-label="Rechercher">
        <p class="sh-count">{{ filteredRows.length }} / {{ rows.length }} catégories</p>
        <article v-for="row in filteredRows" :key="row.id" class="sh-card">
          <h2>{{ row.name }} <small>({{ row.code }}){{ row.isDefault ? ' · défaut' : '' }}</small></h2>
          <div class="sh-grid"><label v-for="[k, label] in fields" :key="k">{{ label }}<input v-model="(row as any)[k]" :type="k === 'name' ? 'text' : 'number'" step="any" min="0"></label></div>
          <div class="sh-actions"><button :disabled="busy" @click="save(row)">Enregistrer</button><button v-if="!row.isDefault" class="danger" :disabled="busy" @click="del(row)">Supprimer</button></div>
        </article>
        <form class="sh-card" @submit.prevent="add"><h2>Nouvelle catégorie</h2>
          <div class="sh-grid"><label>Code<input v-model="draft.code" placeholder="ex. vetements" required></label><label>Nom<input v-model="draft.name" placeholder="Vêtements" required></label></div>
          <div class="sh-actions"><button :disabled="busy">Ajouter</button></div></form>
        <article class="sh-card"><h2>Calibration estimé vs réel</h2>
          <p class="sh-intro">Renseignez « Coût réel payé » sur les commandes. Marge suggérée = réel / brut − 1 (fiable dès 5 commandes).</p>
          <p v-if="!calib.length" class="sh-intro">Pas encore de données.</p>
          <table v-else style="width:100%;font-size:13px;border-collapse:collapse"><thead><tr><th align="left">Catégorie</th><th>Mode</th><th>Cmd</th><th>Estimé</th><th>Réel</th><th>Réel/Est.</th><th>Marge suggérée</th></tr></thead>
            <tbody><tr v-for="c in calib" :key="c.category + c.mode"><td>{{ c.category }}</td><td align="center">{{ c.mode }}</td><td align="center">{{ c.count }}</td><td align="right">{{ Math.round(c.estimated) }}</td><td align="right">{{ Math.round(c.real) }}</td><td align="center">{{ c.ratioRealOverEstimated ?? '—' }}</td><td align="center">{{ c.suggestedMarginPct ?? '—' }}% {{ c.reliable ? '' : '(peu fiable)' }}</td></tr></tbody></table>
        </article>
      </template>
    </section>
  </main>
</template>

<style scoped>
.sh-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.sh-head{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3ebe4}.sh-head a{font-weight:800;color:#17372e;text-decoration:none}.sh-head a span{color:#087f78}.sh-head>span{color:#718079;font-size:13px}.sh-head button{margin-left:auto;border:0;background:none;font-weight:700;cursor:pointer}.sh-content{width:min(820px,calc(100% - 28px));margin:32px auto 80px}.sh-search{width:100%;margin-top:14px;box-sizing:border-box}.sh-count{margin:8px 0 0;font-size:12px;color:#78877e}.sh-intro{color:#687a70;font-size:13px;line-height:1.6}.sh-card{margin-top:18px;padding:20px;background:#fff;border:1px solid #e1eae3;border-radius:14px}.sh-card h2{margin:0 0 14px;font-size:17px}.sh-card h2 small{color:#78877e;font-weight:500}.sh-login{max-width:420px;margin:0 auto;display:grid;gap:14px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#43584d}input{height:40px;padding:0 10px;border:1px solid #bdcec2;border-radius:8px;font:inherit}.sh-actions{display:flex;gap:10px;margin-top:14px}button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:800;cursor:pointer}button.danger{background:#a34532}button:disabled{opacity:.6}.sh-msg{padding:10px 12px;border-radius:8px;background:#effaf2;color:#1a7545;font-size:13px}.sh-msg.error{background:#fff4f0;color:#a34532}
</style>
