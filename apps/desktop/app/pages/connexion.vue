<script setup lang="ts">
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const auth = useDesktopAuth();
const fr = computed(() => locale.value === 'fr');
const identifier = ref('');
const password = ref('');
const busy = ref(false);
const orderReturn = ref('/');
onMounted(() => { const n = sessionStorage.getItem('mada-after-login'); if (n && n.startsWith('/')) orderReturn.value = n; });
const error = ref('');

// Sign-in and account creation share this page: /connexion?mode=inscription opens the second.
const route = useRoute();
const mode = computed<'login' | 'register'>(() => route.query.mode === 'inscription' ? 'register' : 'login');
function setMode(next: 'login' | 'register') {
  error.value = ''; notice.value = ''; fieldErrors.value = {};
  void navigateTo({ query: next === 'register' ? { mode: 'inscription' } : {} }, { replace: true });
}
const notice = ref('');
const firstName = ref('');
const lastName = ref('');
const email = ref('');
const phone = ref('');
const newPassword = ref('');
const confirmPassword = ref('');
const showPassword = ref(false);
const fieldErrors = ref<Record<string, string>>({});
const MIN_PASSWORD = 12; // same rule as the API

// Madagascar numbers typed locally (034…) become +26134…; other numbers must already start with +.
function normalisePhone(value: string) {
  const compact = value.replace(/[\s.-]/g, '');
  if (!compact) return '';
  if (/^0\d{9}$/.test(compact)) return `+261${compact.slice(1)}`;
  return compact;
}

const registerErrors: Record<string, { fr: string; mg: string }> = {
  AUTH_ACCOUNT_EXISTS: { fr: 'Un compte existe déjà avec cet e-mail ou ce téléphone. Connectez-vous.', mg: 'Efa misy kaonty amin’io mailaka na telefaonina io. Midira.' }, // MG: à relire
  AUTH_DELIVERY_UNAVAILABLE: { fr: 'L’envoi de l’e-mail de confirmation est indisponible pour le moment. Réessayez plus tard.', mg: 'Tsy azo alefa aloha ny mailaka fanamarinana. Andramo indray any aoriana.' }, // MG: à relire
  RATE_LIMIT_EXCEEDED: { fr: 'Trop de tentatives. Réessayez dans une minute.', mg: 'Be loatra ny andrana. Andramo indray afaka iray minitra.' }, // MG: à relire
  AUTH_CONTACT_REQUIRED: { fr: 'Indiquez un e-mail ou un téléphone.', mg: 'Ampidiro mailaka na telefaonina.' }, // MG: à relire
  REQUEST_INVALID: { fr: 'Vérifiez les champs : e-mail valide, téléphone au format +261…, mot de passe de 12 caractères minimum.', mg: 'Hamarino ireo saha: mailaka marina, telefaonina +261…, tenimiafina 12 litera farafahakeliny.' }, // MG: à relire
};

function validateRegistration() {
  const errors: Record<string, string> = {};
  const f = fr.value;
  if (!firstName.value.trim()) errors.firstName = f ? 'Indiquez votre prénom.' : 'Ampidiro ny fanampin’anaranao.'; // MG: à relire
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) errors.email = f ? 'Saisissez une adresse e-mail valide.' : 'Ampidiro mailaka marina.'; // MG: à relire
  const p = normalisePhone(phone.value);
  if (p && !/^\+[1-9]\d{7,14}$/.test(p)) errors.phone = f ? 'Numéro invalide : ex. 034 12 345 67 ou +261341234567.' : 'Diso ny laharana: oh. 034 12 345 67 na +261341234567.'; // MG: à relire
  if (newPassword.value.length < MIN_PASSWORD) errors.password = f ? `Au moins ${MIN_PASSWORD} caractères.` : `Litera ${MIN_PASSWORD} farafahakeliny.`; // MG: à relire
  if (confirmPassword.value !== newPassword.value) errors.confirm = f ? 'Les deux mots de passe ne sont pas identiques.' : 'Tsy mitovy ireo tenimiafina roa.'; // MG: à relire
  fieldErrors.value = errors;
  return Object.keys(errors).length === 0;
}

async function submitRegistration() {
  error.value = ''; notice.value = '';
  if (!validateRegistration()) return;
  busy.value = true;
  const mail = email.value.trim();
  try {
    await $fetch('/api/auth/register', { method: 'POST', body: { firstName: firstName.value, lastName: lastName.value, email: mail, phone: normalisePhone(phone.value) || undefined, password: newPassword.value, locale: locale.value } });
  } catch (cause: any) {
    const code = String(cause?.data?.statusMessage || cause?.statusMessage || '');
    error.value = (registerErrors[code] ?? { fr: 'Inscription impossible pour le moment. Réessayez.', mg: 'Tsy afaka misoratra anarana aloha. Andramo indray.' })[locale.value]; // MG: à relire
    busy.value = false;
    return;
  }
  // The account exists. Sign in straight away when the API allows it; otherwise the e-mail confirmation comes first.
  try {
    await auth.login(mail, newPassword.value, locale.value);
    newPassword.value = ''; confirmPassword.value = '';
    const next = sessionStorage.getItem('mada-after-login');
    sessionStorage.removeItem('mada-after-login');
    await navigateTo(next && next.startsWith('/') ? next : '/');
  } catch {
    newPassword.value = ''; confirmPassword.value = '';
    identifier.value = mail;
    notice.value = fr.value
      ? `Compte créé. Ouvrez l’e-mail envoyé à ${mail} pour confirmer votre adresse, puis connectez-vous.`
      : `Voaforona ny kaonty. Sokafy ny mailaka nalefa tany amin’ny ${mail} hanamafisana ny adiresinao, dia midira.`; // MG: à relire
    void navigateTo({ query: {} }, { replace: true });
  } finally { busy.value = false; }
}

useHead(() => ({ title: mode.value === 'register' ? (fr.value ? 'Créer un compte · MadaTaobao' : 'Hamorona kaonty · MadaTaobao') : (fr.value ? 'Connexion · MadaTaobao' : 'Fidirana · MadaTaobao') }));

function setLocale(value: Locale) {
  locale.value = value;
  localStorage.setItem('mada-locale', value);
  document.documentElement.lang = value;
}

async function submit() {
  busy.value = true; error.value = '';
  try {
    await auth.login(identifier.value, password.value, locale.value);
    password.value = '';
    const next = sessionStorage.getItem('mada-after-login');
    sessionStorage.removeItem('mada-after-login');
    await navigateTo(next && next.startsWith('/') ? next : '/');
  } catch {
    error.value = fr.value ? 'Identifiants incorrects ou compte non activé.' : 'Tsy marina ny mombamomba na tsy mbola mavitrika ny kaonty.';
  } finally { busy.value = false; }
}

onMounted(() => {
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
});
</script>

<template>
  <div class="signin-page">
    <header class="site-header">
      <div class="header-inner page-width">
        <NuxtLink class="brand" to="/" aria-label="MadaTaobao accueil">
          <span class="brand-mark"><span></span><span></span><span></span></span>
          <span class="brand-word">mada<span>taobao</span></span>
        </NuxtLink>
        <div class="header-actions">
          <div class="language-switch" role="group" :aria-label="fr ? 'Choisir la langue' : 'Hisafidy fiteny'">
            <button type="button" :class="{ active: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>

    <main class="page-width signin-main">
      <section class="signin-card">
        <template v-if="auth.signedIn.value">
          <h1>{{ fr ? 'Vous êtes connecté' : 'Tafiditra ianao' }}</h1>
          <NuxtLink class="button button-primary" to="/">{{ fr ? 'Continuer mes achats' : 'Hanohy hividy' }}</NuxtLink>
          <button type="button" class="signin-link" @click="auth.logout(locale)">{{ fr ? 'Se déconnecter' : 'Hivoaka' }}</button>
        </template>
        <template v-else>
          <div class="signin-tabs" role="group" :aria-label="fr ? 'Connexion ou inscription' : 'Hiditra na hisoratra anarana'">
            <button type="button" :class="{ active: mode === 'login' }" :aria-pressed="mode === 'login'" @click="setMode('login')">{{ fr ? 'Se connecter' : 'Hiditra' }}</button>
            <button type="button" :class="{ active: mode === 'register' }" :aria-pressed="mode === 'register'" @click="setMode('register')">{{ fr ? 'Créer un compte' : 'Hamorona kaonty' }}</button>
          </div>
          <h1>{{ mode === 'register' ? (fr ? 'Créer un compte' : 'Hamorona kaonty') : (fr ? 'Se connecter' : 'Hiditra') }}</h1>
          <p class="signin-lead">{{ mode === 'register'
            ? (fr ? 'Un compte pour suivre vos commandes et garder vos favoris.' : 'Kaonty iray hanarahana ny kaomandinao sy hitahirizana ny tianao.')
            : (fr ? 'Suivez vos commandes et retrouvez vos produits sur tous vos appareils.' : 'Araho ny kaomandinao ary hitady ny vokatrao amin’ny fitaovana rehetra.') }}</p>
          <p v-if="notice" class="signin-notice" role="status">{{ notice }}</p>
          <GoogleSignInButton :locale="locale" :return-to="orderReturn" />
          <FacebookSignInButton v-if="false" :locale="locale" :return-to="orderReturn" />
          <p class="signin-or"><span>{{ fr ? 'ou' : 'na' }}</span></p>
          <form v-if="mode === 'login'" @submit.prevent="submit">
            <label><span>{{ fr ? 'E-mail ou téléphone' : 'Mailaka na telefaonina' }}</span><input v-model="identifier" type="text" autocomplete="username" required maxlength="320"></label>
            <label><span>{{ fr ? 'Mot de passe' : 'Tenimiafina' }}</span><input v-model="password" type="password" autocomplete="current-password" required maxlength="128"></label>
            <p v-if="error" class="signin-error" role="alert">{{ error }}</p>
            <button class="button button-primary" type="submit" :disabled="busy">{{ busy ? '…' : (fr ? 'Se connecter' : 'Hiditra') }}</button>
          </form>
          <form v-else novalidate @submit.prevent="submitRegistration">
            <div class="signin-row">
              <label for="reg-first"><span>{{ fr ? 'Prénom' : 'Fanampin’anarana' }}</span>
                <input id="reg-first" v-model="firstName" type="text" autocomplete="given-name" required maxlength="100" :aria-invalid="Boolean(fieldErrors.firstName)" :aria-describedby="fieldErrors.firstName ? 'reg-first-error' : undefined">
                <small v-if="fieldErrors.firstName" id="reg-first-error" class="field-error">{{ fieldErrors.firstName }}</small>
              </label>
              <label for="reg-last"><span>{{ fr ? 'Nom' : 'Anarana' }}</span>
                <input id="reg-last" v-model="lastName" type="text" autocomplete="family-name" maxlength="100">
              </label>
            </div>
            <label for="reg-email"><span>{{ fr ? 'E-mail' : 'Mailaka' }}</span>
              <input id="reg-email" v-model="email" type="email" autocomplete="email" inputmode="email" required maxlength="320" :aria-invalid="Boolean(fieldErrors.email)" :aria-describedby="fieldErrors.email ? 'reg-email-error' : undefined">
              <small v-if="fieldErrors.email" id="reg-email-error" class="field-error">{{ fieldErrors.email }}</small>
            </label>
            <label for="reg-phone"><span>{{ fr ? 'Téléphone (facultatif)' : 'Telefaonina (tsy voatery)' }}</span>
              <input id="reg-phone" v-model="phone" type="tel" autocomplete="tel" inputmode="tel" maxlength="20" placeholder="034 12 345 67" :aria-invalid="Boolean(fieldErrors.phone)" :aria-describedby="fieldErrors.phone ? 'reg-phone-error' : undefined">
              <small v-if="fieldErrors.phone" id="reg-phone-error" class="field-error">{{ fieldErrors.phone }}</small>
            </label>
            <label for="reg-password"><span>{{ fr ? 'Mot de passe' : 'Tenimiafina' }}</span>
              <span class="password-field">
                <input id="reg-password" v-model="newPassword" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" required :minlength="MIN_PASSWORD" maxlength="128" :aria-invalid="Boolean(fieldErrors.password)" aria-describedby="reg-password-hint">
                <button type="button" class="password-toggle" :aria-pressed="showPassword" :aria-label="showPassword ? (fr ? 'Masquer le mot de passe' : 'Afeno ny tenimiafina') : (fr ? 'Afficher le mot de passe' : 'Asehoy ny tenimiafina')" @click="showPassword = !showPassword">{{ showPassword ? (fr ? 'Masquer' : 'Afeno') : (fr ? 'Afficher' : 'Asehoy') }}</button>
              </span>
              <small id="reg-password-hint" :class="fieldErrors.password ? 'field-error' : 'field-hint'">{{ fieldErrors.password || (fr ? `${MIN_PASSWORD} caractères minimum.` : `Litera ${MIN_PASSWORD} farafahakeliny.`) }}</small>
            </label>
            <label for="reg-confirm"><span>{{ fr ? 'Confirmer le mot de passe' : 'Hamafiso ny tenimiafina' }}</span>
              <input id="reg-confirm" v-model="confirmPassword" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" required maxlength="128" :aria-invalid="Boolean(fieldErrors.confirm)" :aria-describedby="fieldErrors.confirm ? 'reg-confirm-error' : undefined">
              <small v-if="fieldErrors.confirm" id="reg-confirm-error" class="field-error">{{ fieldErrors.confirm }}</small>
            </label>
            <p v-if="error" class="signin-error" role="alert">{{ error }}</p>
            <button class="button button-primary" type="submit" :disabled="busy">{{ busy ? '…' : (fr ? 'Créer mon compte' : 'Hamorona ny kaontiko') }}</button>
          </form>
          <p class="signin-switch">{{ mode === 'login' ? (fr ? 'Pas encore de compte ?' : 'Mbola tsy manana kaonty?') : (fr ? 'Déjà un compte ?' : 'Efa manana kaonty?') }}
            <button type="button" class="signin-link" @click="setMode(mode === 'login' ? 'register' : 'login')">{{ mode === 'login' ? (fr ? 'Créer un compte' : 'Hamorona kaonty') : (fr ? 'Se connecter' : 'Hiditra') }}</button>
          </p>
        </template>
      </section>
    </main>
  </div>
</template>
