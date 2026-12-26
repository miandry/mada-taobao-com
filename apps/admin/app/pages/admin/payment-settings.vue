<script setup lang="ts">
type Setting = { method: string; enabled: boolean; phone: string; accountName: string; instructions: string };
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

const rows = ref<Setting[]>([]);
const labels: Record<string, string> = { MVOLA: 'MVola', ORANGE_MONEY: 'Orange Money', CARD: 'Carte Visa' };
const busy = ref(false);
const message = ref('');
const isError = ref(false);
function note(text: string, error = false) { message.value = text; isError.value = error; }
async function loadRows() { const r = await requestWithRefresh<Setting[]>('/api/admin/payment-settings'); rows.value = r.data ?? []; }
async function signIn() {
  busy.value = true; note('');
  try {
    const result = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = result.data.accessToken; password.value = '';
    await loadRows();
  } catch (error: any) { token.value = ''; note(error?.data?.message || 'Connexion refusée. Utilisez un compte administrateur.', true); }
  finally { busy.value = false; }
}
async function save() {
  busy.value = true; note('');
  try { const r = await requestWithRefresh<Setting[]>('/api/admin/payment-settings', { method: 'PATCH', body: rows.value }); rows.value = r.data ?? rows.value; note('Paramètres de paiement enregistrés.'); }
  catch (error: any) { note(error?.data?.message || 'Enregistrement impossible.', true); }
  finally { busy.value = false; }
}
async function signOut() {
  try { await $fetch('/api/auth/logout', { method: 'POST', headers: { 'x-locale': locale.value } }); } catch {}
  token.value = ''; rows.value = [];
}
onMounted(async () => {
  try { await renewAccessToken(); } catch { token.value = ''; checking.value = false; return; }
  try { await loadRows(); } catch (error: any) { if (error?.status === 401 || error?.statusCode === 401 || error?.response?.status === 401) token.value = ''; else message.value = error?.data?.message || 'Chargement impossible.'; }
  checking.value = false;
});
useSeoMeta({ title: 'Administration · Paiement' });
</script>

<template>
  <main class="sh-admin">
    <header class="sh-head"><a :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · Paiement</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="sh-content">
      <div v-if="checking" class="adm-loader" role="status"><span class="adm-spin"></span><span>Chargement…</span></div>
      <template v-else-if="!token">
        <form class="sh-card sh-login" @submit.prevent="signIn"><h1>Connexion</h1>
          <label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label>
          <label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label>
          <button :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
      </template>
      <template v-else>
        <h1>Paramètres de paiement</h1>
        <p class="sh-intro">Ces informations sont affichées au client sur l’écran de paiement de la commande (numéro où envoyer l’argent, nom du compte, consignes). Une méthode désactivée n’apparaît plus.</p>
        <p v-if="message" class="sh-msg" :class="{ error: isError }" role="status">{{ message }}</p>
        <article v-for="row in rows" :key="row.method" class="sh-card">
          <h2>{{ labels[row.method] || row.method }}</h2>
          <div class="sh-grid">
            <label>Numéro de téléphone / compte<input v-model="row.phone" maxlength="40" placeholder="034 00 000 00"></label>
            <label>Nom du compte<input v-model="row.accountName" maxlength="120" placeholder="Mada Taobao"></label>
          </div>
          <label style="margin-top:12px">Consignes pour le client<input v-model="row.instructions" maxlength="500" placeholder="Ex. : mettez le numéro de commande en référence"></label>
          <label class="sh-check"><input v-model="row.enabled" type="checkbox"> Activé (visible côté client)</label>
        </article>
        <div class="sh-actions"><button :disabled="busy" @click="save">{{ busy ? 'Enregistrement…' : 'Enregistrer' }}</button></div>
      </template>
    </section>
  </main>
</template>

<style scoped>
.sh-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.sh-head{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3ebe4}.sh-head a{font-weight:800;color:#17372e;text-decoration:none}.sh-head a span{color:#087f78}.sh-head>span{color:#718079;font-size:13px}.sh-head button{margin-left:auto;border:0;background:none;font-weight:700;cursor:pointer}.sh-content{width:min(820px,calc(100% - 28px));margin:32px auto 80px}.sh-search{width:100%;margin-top:14px;box-sizing:border-box}.sh-count{margin:8px 0 0;font-size:12px;color:#78877e}.sh-intro{color:#687a70;font-size:13px;line-height:1.6}.sh-card{margin-top:18px;padding:20px;background:#fff;border:1px solid #e1eae3;border-radius:14px}.sh-card h2{margin:0 0 14px;font-size:17px}.sh-card h2 small{color:#78877e;font-weight:500}.sh-login{max-width:420px;margin:0 auto;display:grid;gap:14px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#43584d}input{height:40px;padding:0 10px;border:1px solid #bdcec2;border-radius:8px;font:inherit}.sh-actions{display:flex;gap:10px;margin-top:14px}button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:800;cursor:pointer}button.danger{background:#a34532}button:disabled{opacity:.6}.sh-msg{padding:10px 12px;border-radius:8px;background:#effaf2;color:#1a7545;font-size:13px}.sh-msg.error{background:#fff4f0;color:#a34532}
.sh-check{display:flex;align-items:center;gap:8px;margin-top:12px}.sh-check input{height:auto}
</style>
