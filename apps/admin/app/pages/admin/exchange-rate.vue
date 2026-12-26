<script setup lang="ts">
type RateRecord = { id: string; rate: string; effectiveRate: string; source: string; effectiveFrom: string; effectiveTo: string | null; createdAt: string };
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
  options: { method?: 'GET' | 'PATCH'; body?: unknown } = {},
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

const rate = ref('');
const history = ref<RateRecord[]>([]);
const busy = ref(false);
const message = ref('');
const isError = ref(false);
const current = computed(() => history.value[0] ?? null);
const preview = computed(() => {
  const amount = Number(rate.value);
  return Number.isFinite(amount) && amount > 0 ? new Intl.NumberFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 0 }).format(amount * 100) : '—';
});

async function signIn() {
  busy.value = true; message.value = ''; isError.value = false;
  try {
    const result = await $fetch<ApiResult<{ accessToken: string }>>('/api/auth/login', { method: 'POST', body: { identifier: identifier.value, password: password.value }, headers: { 'x-locale': locale.value } });
    token.value = result.data.accessToken;
    password.value = '';
    await loadRates();
  } catch (error: any) {
    token.value = '';
    isError.value = true;
    message.value = error?.data?.message || (locale.value === 'mg' ? 'Tsy tafiditra. Kaonty mpitantana ihany no mahazo miditra.' : 'Connexion refusée. Utilisez un compte administrateur.');
  } finally { busy.value = false; }
}

async function loadRates() {
  const result = await requestWithRefresh<RateRecord[]>('/api/admin/exchange-rate');
  history.value = result.data ?? [];
  rate.value = history.value[0]?.rate ?? '';
}

async function saveRate() {
  const value = Number(rate.value);
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) {
    isError.value = true; message.value = locale.value === 'mg' ? 'Ampidiro tahan’ny fifanakalozana mihoatra ny aotra.' : 'Saisissez un taux supérieur à zéro.';
    return;
  }
  busy.value = true; message.value = ''; isError.value = false;
  try {
    const result = await requestWithRefresh<RateRecord>(
      '/api/admin/exchange-rate',
      { method: 'PATCH', body: { rate: value } },
    );
    history.value = [result.data, ...history.value];
    rate.value = result.data.rate;
    message.value = locale.value === 'mg' ? 'Voatahiry ny tahan’ny RMB ho Ariary.' : 'Taux RMB → Ariary enregistré.';
  } catch (error: any) {
    isError.value = true; message.value = error?.data?.message || (locale.value === 'mg' ? 'Tsy voatahiry ny tahan’ny fifanakalozana.' : 'Impossible d’enregistrer le taux de change.');
  } finally { busy.value = false; }
}

async function signOut() {
  try {
    await $fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'x-locale': locale.value },
    });
  } catch {
    message.value = locale.value === 'mg'
      ? 'Nisy olana tamin’ny fanakatonana ny session.'
      : 'La déconnexion serveur a rencontré une erreur.';
    isError.value = true;
  } finally {
    token.value = '';
    history.value = [];
    rate.value = '';
    password.value = '';
  }
}

function formatDate(value: string) { return new Intl.DateTimeFormat(locale.value === 'mg' ? 'mg-MG' : 'fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }

async function restoreSession() {
  try {
    await renewAccessToken();
    await loadRates();
  } catch {
    token.value = '';
  } finally {
    checking.value = false;
  }
}

onMounted(() => {
  void restoreSession();
});

useSeoMeta({ title: 'Administration · Taux RMB / Ariary' });
</script>

<template>
  <main class="fx-admin">
    <header class="fx-admin-header"><a class="fx-admin-brand" :href="storefrontUrl">Mada<span>Taobao</span></a><span>Administration · Tarification</span><AdminUserMenu :token="token" @signout="signOut" /></header>
    <section class="fx-admin-content">
      <a :href="storefrontUrl" class="fx-back-link">← Retour à MadaTaobao</a>
      <div v-if="checking" class="adm-loader" role="status"><span class="adm-spin"></span><span>Chargement…</span></div>
      <template v-else-if="!token">
        <div class="fx-card fx-login-card"><div class="fx-kicker">ACCÈS ADMINISTRATEUR</div><h1>Connexion</h1><p>Connectez-vous avec un compte administrateur pour gérer le taux RMB / Ariary.</p>
          <form @submit.prevent="signIn"><label>E-mail ou téléphone<input v-model="identifier" autocomplete="username" required></label><label>Mot de passe<input v-model="password" type="password" autocomplete="current-password" required></label><button class="fx-primary" :disabled="busy">{{ busy ? 'Connexion…' : 'Se connecter' }}</button></form>
        </div>
      </template>
      <template v-else>
        <div class="fx-kicker">PARAMÈTRES DE CHANGE</div><h1>Taux RMB vers Ariary</h1><p class="fx-intro">Définissez la valeur utilisée pour afficher les prix des produits en Ariary. Le taux saisi correspond à <strong>1 CNY en MGA</strong>.</p>
        <section class="fx-card fx-rate-card"><div class="fx-card-heading"><div><span class="fx-overline">TAUX ACTUEL</span><h2>{{ current ? `1 CNY = ${new Intl.NumberFormat(locale === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 4 }).format(Number(current.effectiveRate))} Ar` : 'Aucun taux configuré' }}</h2><p v-if="current">Depuis le {{ formatDate(current.effectiveFrom) }}</p><p v-else>Ajoutez le premier taux pour afficher les conversions en Ariary.</p></div><span class="fx-currency-badge">¥ → Ar</span></div>
          <form class="fx-rate-form" @submit.prevent="saveRate"><label for="fx-rate">Valeur MGA pour 1 RMB (CNY)</label><div class="fx-rate-input"><span>1 CNY =</span><input id="fx-rate" v-model="rate" type="number" min="0.00000001" max="1000000" step="0.00000001" inputmode="decimal" placeholder="Ex. 635.425" required><strong>Ar</strong></div><small>Exemple indicatif : 100 CNY = {{ preview }} Ar. Le montant affiché est une conversion du prix fournisseur, hors transport et frais.</small><button class="fx-primary" :disabled="busy">{{ busy ? 'Enregistrement…' : 'Enregistrer le taux' }}</button></form>
        </section>
        <p v-if="message" class="fx-message" :class="{ error: isError }" role="status">{{ message }}</p>
        <section class="fx-history"><h2>Historique des taux</h2><article v-for="item in history" :key="item.id" class="fx-history-row"><div><strong>1 CNY = {{ new Intl.NumberFormat(locale === 'mg' ? 'mg-MG' : 'fr-FR', { maximumFractionDigits: 8 }).format(Number(item.effectiveRate)) }} Ar</strong><small>{{ formatDate(item.effectiveFrom) }} · {{ item.source === 'ADMIN' ? 'Saisi par un administrateur' : item.source }}</small></div><span v-if="item.id === current?.id" class="fx-current-pill">Actuel</span><small v-else-if="item.effectiveTo">Jusqu’au {{ formatDate(item.effectiveTo) }}</small></article><p v-if="!history.length" class="fx-empty">Aucun historique pour le moment.</p></section>
      </template>
      <p v-if="!token && message" class="fx-message error" role="alert">{{ message }}</p>
    </section>
  </main>
</template>

<style scoped>
.fx-admin{min-height:100vh;background:#f4f7f3;color:#17372e;font-family:'DM Sans',Arial,sans-serif}.fx-admin-header{height:72px;display:flex;align-items:center;gap:20px;padding:0 max(24px,calc((100% - 1000px)/2));border-bottom:1px solid #e3ebe4;background:#fff}.fx-admin-brand{font:800 18px Manrope,Arial,sans-serif;color:#17372e;text-decoration:none}.fx-admin-brand span{color:#087f78}.fx-admin-header>span{color:#718079;font-size:13px}.fx-admin-header>button{margin-left:auto;border:0;background:transparent;color:#587064;font-weight:700;cursor:pointer}.fx-admin-content{width:min(760px,calc(100% - 36px));margin:48px auto 80px}.fx-back-link{display:inline-block;margin-bottom:27px;color:#087f78;font-size:13px;text-decoration:none}.fx-kicker,.fx-overline{color:#087f78;font-size:10px;font-weight:800;letter-spacing:1.3px}.fx-admin h1{margin:9px 0;font:800 clamp(27px,4vw,38px) Manrope,Arial,sans-serif;letter-spacing:-1px}.fx-intro,.fx-login-card>p{max-width:590px;color:#687a70;font-size:14px;line-height:1.65}.fx-card{margin-top:25px;padding:25px;border:1px solid #e1eae3;border-radius:16px;background:#fff;box-shadow:0 10px 32px #163b2d0b}.fx-login-card{max-width:450px;margin:0 auto;padding:30px}.fx-login-card form{display:grid;gap:15px;margin-top:21px}.fx-login-card label,.fx-rate-form>label{display:grid;gap:7px;color:#43584d;font-size:12px;font-weight:700}.fx-login-card input,.fx-rate-input input{height:44px;padding:0 12px;border:1px solid #bdcec2;border-radius:9px;background:#fff;color:#17372e;font:500 14px inherit}.fx-login-card input:focus,.fx-rate-input input:focus{border-color:#08764f;outline:0;box-shadow:0 0 0 4px #08764f22}.fx-card-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:21px;border-bottom:1px solid #edf1ee}.fx-card-heading h2{margin:8px 0 4px;font:800 22px Manrope,Arial,sans-serif}.fx-card-heading p{margin:0;color:#76857c;font-size:12px}.fx-currency-badge{padding:9px 12px;border-radius:10px;background:#e8f7ed;color:#08764f;font-size:12px;font-weight:900;white-space:nowrap}.fx-rate-form{display:grid;gap:10px;padding-top:20px}.fx-rate-input{height:52px;display:flex;align-items:center;gap:10px;padding:5px 11px;border:1px solid #bdcec2;border-radius:10px}.fx-rate-input:focus-within{border:2px solid #08764f;box-shadow:0 0 0 4px #08764f22}.fx-rate-input span,.fx-rate-input strong{color:#456354;font-size:13px;font-weight:800;white-space:nowrap}.fx-rate-input input{width:100%;height:40px;padding-inline:4px;border:0;outline:0;box-shadow:none;font-size:16px}.fx-rate-input input:focus{border:0;box-shadow:none}.fx-rate-form small{color:#78877e;font-size:11px;line-height:1.5}.fx-primary{min-height:45px;margin-top:5px;padding:0 18px;border:0;border-radius:9px;background:#087f78;color:#fff;font-size:13px;font-weight:800;cursor:pointer}.fx-primary:disabled{opacity:.6}.fx-message{margin:15px 0;padding:12px 14px;border:1px solid #b9e0c7;border-radius:9px;background:#effaf2;color:#1a7545;font-size:13px}.fx-message.error{border-color:#efd2c8;background:#fff4f0;color:#a34532}.fx-history{margin-top:31px}.fx-history h2{font:800 19px Manrope,Arial,sans-serif}.fx-history-row{min-height:65px;display:flex;align-items:center;justify-content:space-between;gap:15px;padding:12px 14px;border-bottom:1px solid #e5ece7;background:#fff}.fx-history-row:first-of-type{border-radius:10px 10px 0 0}.fx-history-row>div{display:grid;gap:5px}.fx-history-row strong{font-size:13px}.fx-history-row small,.fx-empty{color:#77867c;font-size:11px}.fx-current-pill{padding:5px 8px;border-radius:14px;background:#e7f7ec;color:#167444;font-size:10px;font-weight:800}.fx-empty{padding:15px;background:#fff}@media(max-width:560px){.fx-admin-header{height:62px;padding:0 18px}.fx-admin-header>span{font-size:11px}.fx-admin-content{margin-top:27px}.fx-card{padding:19px}.fx-login-card{padding:22px}.fx-card-heading h2{font-size:18px}.fx-history-row{align-items:flex-start}.fx-currency-badge{font-size:10px}}
</style>
