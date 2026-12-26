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

useHead(() => ({ title: fr.value ? 'Connexion · MadaTaobao' : 'Fidirana · MadaTaobao' }));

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
          <h1>{{ fr ? 'Se connecter' : 'Hiditra' }}</h1>
          <p class="signin-lead">{{ fr ? 'Suivez vos commandes et retrouvez vos produits sur tous vos appareils.' : 'Araho ny kaomandinao ary hitady ny vokatrao amin’ny fitaovana rehetra.' }}</p>
          <GoogleSignInButton :locale="locale" :return-to="orderReturn" />
          <FacebookSignInButton v-if="false" :locale="locale" :return-to="orderReturn" />
          <p class="signin-or"><span>{{ fr ? 'ou' : 'na' }}</span></p>
          <form @submit.prevent="submit">
            <label><span>{{ fr ? 'E-mail ou téléphone' : 'Mailaka na telefaonina' }}</span><input v-model="identifier" type="text" autocomplete="username" required maxlength="320"></label>
            <label><span>{{ fr ? 'Mot de passe' : 'Tenimiafina' }}</span><input v-model="password" type="password" autocomplete="current-password" required maxlength="128"></label>
            <p v-if="error" class="signin-error" role="alert">{{ error }}</p>
            <button class="button button-primary" type="submit" :disabled="busy">{{ busy ? '…' : (fr ? 'Se connecter' : 'Hiditra') }}</button>
          </form>
        </template>
      </section>
    </main>
  </div>
</template>
