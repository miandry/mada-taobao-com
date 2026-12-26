<script setup lang="ts">
type ApiResult<T> = { success: boolean; data: T };
type Prov = { provider: string; model: string; defaultModel: string; hasKey: boolean; keyHint: string };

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

const busy = ref(false);
const message = ref('');
const isError = ref(false);
function note(text: string, error = false) { message.value = text; isError.value = error; }
const labels: Record<string, string> = { CLAUDE: 'Claude (Anthropic)', GEMINI: 'Gemini (Google)', GROK: 'Grok (xAI)' };
const cfg = reactive<{ enabled: boolean; provider: string }>({ enabled: true, provider: 'CLAUDE' });
const provs = ref<Prov[]>([]);
const form = reactive<Record<string, { model: string; apiKey: string; clearKey: boolean }>>({});
const testRes = ref<any>(null);

async function load() {
  const r = await requestWithRefresh<any>('/api/admin/ai-settings');
  cfg.enabled = r.data.enabled; cfg.provider = r.data.provider; provs.value = r.data.providers;
  for (const p of r.data.providers) form[p.provider] = { model: p.model, apiKey: '', clearKey: false };
}
async function signIn() {
  busy.value = true; note('');
  try {
    const result = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = result.data.accessToken; password.value = ''; await load();
  } catch (error: any) { token.value = ''; note(error?.data?.message || 'Connexion refusée. Utilisez un compte administrateur.', true); }
  finally { busy.value = false; }
}
async function save() {
  busy.value = true; note('');
  try {
    const providers: Record<string, any> = {};
    for (const p of provs.value) {
      const f = form[p.provider]; const o: Record<string, unknown> = { model: f.model };
      if (f.apiKey.trim()) o.apiKey = f.apiKey.trim();
      if (f.clearKey) o.clearKey = true;
      providers[p.provider] = o;
    }
    await requestWithRefresh('/api/admin/ai-settings', { method: 'PATCH', body: { enabled: cfg.enabled, provider: cfg.provider, providers } });
    note('Paramètres IA enregistrés.'); await load();
  } catch (error: any) { note(error?.data?.message || 'Enregistrement impossible.', true); }
  finally { busy.value = false; }
}
async function runTest() {
  busy.value = true; note(''); testRes.value = null;
  try { const r = await requestWithRefresh<any>('/api/admin/ai-settings/test', { method: 'POST' }); testRes.value = r.data; }
  catch (error: any) { note(error?.data?.message || 'Test impossible.', true); }
  finally { busy.value = false; }
}
async function signOut() {
  try { await $fetch('/api/auth/logout', { method: 'POST', headers: { 'x-locale': locale.value } }); } catch {}
  token.value = '';
}
onMounted(async () => {
  try { await renewAccessToken(); } catch { token.value = ''; checking.value = false; return; }
  try { await load(); } catch (error: any) { if (error?.status === 401 || error?.statusCode === 401 || error?.response?.status === 401) token.value = ''; else message.value = error?.data?.message || 'Chargement impossible.'; }
  checking.value = false;
});
useSeoMeta({ title: 'Administration · IA' });
</script>
<template>
  <main class="sh-admin">
    <header class="sh-head"><a :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · IA</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="sh-content">
      <div v-if="checking" class="adm-loader" role="status"><span class="adm-spin"></span><span>Chargement…</span></div>
      <template v-else-if="!token">
        <form class="sh-card sh-login" @submit.prevent="signIn"><h1>Connexion</h1>
          <label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label>
          <label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label>
          <button :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
      </template>
      <template v-else>
        <h1>Intelligence artificielle</h1>
        <p class="sh-intro">Sert à estimer poids et volume des produits sans mesures (estimation de transport). Choisissez le fournisseur actif ; les clés ne sont jamais réaffichées.</p>
        <p v-if="message" class="sh-msg" :class="{ error: isError }" role="status">{{ message }}</p>
        <form class="sh-card" @submit.prevent="save">
          <h2>Fournisseur actif</h2>
          <div class="sh-grid">
            <label>Fournisseur<select v-model="cfg.provider"><option v-for="p in provs" :key="p.provider" :value="p.provider">{{ labels[p.provider] || p.provider }}</option></select></label>
            <label>IA activée<select v-model="cfg.enabled"><option :value="true">Oui</option><option :value="false">Non</option></select></label>
          </div>
          <article v-for="p in provs" :key="p.provider" style="margin-top:16px">
            <h2>{{ labels[p.provider] || p.provider }} <small>{{ p.hasKey ? '· clé ••••' + p.keyHint : '· aucune clé' }}</small></h2>
            <div class="sh-grid">
              <label>Modèle<input v-model="form[p.provider].model" :placeholder="p.defaultModel"></label>
              <label>Nouvelle clé API<input v-model="form[p.provider].apiKey" type="password" autocomplete="off" placeholder="laisser vide = inchangée"></label>
              <label v-if="p.hasKey"><span><input v-model="form[p.provider].clearKey" type="checkbox"> Supprimer la clé</span></label>
            </div>
          </article>
          <div class="sh-actions"><button :disabled="busy">Enregistrer</button><button type="button" :disabled="busy" @click="runTest">Tester le fournisseur actif</button></div>
        </form>
        <article v-if="testRes" class="sh-card"><h2>Résultat du test</h2>
          <p class="sh-msg" :class="{ error: !testRes.ok }">{{ testRes.ok ? 'OK' : 'Échec' }} · {{ testRes.provider }} · {{ testRes.model }}</p>
          <p class="sh-intro">{{ testRes.ok ? testRes.answer : testRes.error }}</p></article>
      </template>
    </section>
  </main>
</template>
<style scoped>
.sh-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.sh-head{height:64px;display:flex;align-items:center;gap:18px;padding:0 24px;background:#fff;border-bottom:1px solid #e3ebe4}.sh-head a{font-weight:800;color:#17372e;text-decoration:none}.sh-head a span{color:#087f78}.sh-head>span{color:#718079;font-size:13px}.sh-head button{margin-left:auto;border:0;background:none;font-weight:700;cursor:pointer}.sh-content{width:min(820px,calc(100% - 28px));margin:32px auto 80px}.sh-search{width:100%;margin-top:14px;box-sizing:border-box}.sh-count{margin:8px 0 0;font-size:12px;color:#78877e}.sh-intro{color:#687a70;font-size:13px;line-height:1.6}.sh-card{margin-top:18px;padding:20px;background:#fff;border:1px solid #e1eae3;border-radius:14px}.sh-card h2{margin:0 0 14px;font-size:17px}.sh-card h2 small{color:#78877e;font-weight:500}.sh-login{max-width:420px;margin:0 auto;display:grid;gap:14px}.sh-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}label{display:grid;gap:6px;font-size:12px;font-weight:700;color:#43584d}input{height:40px;padding:0 10px;border:1px solid #bdcec2;border-radius:8px;font:inherit}.sh-actions{display:flex;gap:10px;margin-top:14px}button{min-height:40px;padding:0 16px;border:0;border-radius:8px;background:#087f78;color:#fff;font-weight:800;cursor:pointer}button.danger{background:#a34532}button:disabled{opacity:.6}.sh-msg{padding:10px 12px;border-radius:8px;background:#effaf2;color:#1a7545;font-size:13px}.sh-msg.error{background:#fff4f0;color:#a34532}
</style>
