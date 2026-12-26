<script setup lang="ts">
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const auth = useDesktopAuth();
const fr = computed(() => locale.value === 'fr');
function setLocale(l: Locale) { locale.value = l; if (import.meta.client) { localStorage.setItem('mada-locale', l); document.documentElement.lang = l; } }

type Me = { name: string; email: string | null; phone: string; emailVerified: boolean; signedIn: boolean };
const me = ref<Me | null>(null);
const loading = ref(true);
const sending = ref(false);
const sent = ref('');
const sendError = ref('');

const errors: Record<string, { fr: string; mg: string }> = {
  AUTH_DELIVERY_UNAVAILABLE: { fr: 'L’envoi des e-mails est indisponible pour le moment. Réessayez plus tard.', mg: 'Tsy azo alefa aloha ny mailaka. Andramo indray any aoriana.' }, // MG: à relire
  RATE_LIMIT_EXCEEDED: { fr: 'Trop de demandes. Réessayez dans une minute.', mg: 'Be loatra ny fangatahana. Andramo indray afaka iray minitra.' }, // MG: à relire
  AUTH_EMAIL_ALREADY_VERIFIED: { fr: 'Votre adresse e-mail est déjà vérifiée.', mg: 'Efa voamarina ny mailakao.' }, // MG: à relire
  AUTH_EMAIL_MISSING: { fr: 'Aucune adresse e-mail n’est associée à ce compte.', mg: 'Tsy misy mailaka mifandray amin’ity kaonty ity.' }, // MG: à relire
  AUTH_UNAUTHORIZED: { fr: 'Votre session a expiré. Reconnectez-vous.', mg: 'Lany ny fidiranao. Midira indray.' }, // MG: à relire
};

async function load() {
  loading.value = true;
  try { me.value = auth.accessToken.value ? await $fetch<Me>('/api/me', { headers: { authorization: `Bearer ${auth.accessToken.value}` } }) : null; }
  catch { me.value = null; }
  finally { loading.value = false; }
}

async function sendVerification() {
  sending.value = true; sent.value = ''; sendError.value = '';
  try {
    const r = await $fetch<{ email: string }>('/api/auth/email-verification', { method: 'POST', headers: { authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value } });
    sent.value = fr.value ? `Lien envoyé à ${r.email}. Ouvrez-le dans les 24 heures.` : `Nalefa tany amin’ny ${r.email} ny rohy. Sokafy ao anatin’ny 24 ora.`; // MG: à relire
  } catch (cause: any) {
    const code = String(cause?.data?.statusMessage || cause?.statusMessage || '');
    if (code === 'AUTH_EMAIL_ALREADY_VERIFIED' && me.value) me.value.emailVerified = true;
    sendError.value = (errors[code] ?? { fr: 'Envoi impossible pour le moment. Réessayez.', mg: 'Tsy afaka nandefa aloha. Andramo indray.' })[locale.value]; // MG: à relire
  } finally { sending.value = false; }
}

onMounted(async () => {
  const s = localStorage.getItem('mada-locale'); if (s === 'fr' || s === 'mg') setLocale(s);
  await auth.restore(locale.value);
  if (!auth.signedIn.value) { sessionStorage.setItem('mada-after-login', '/profil'); await navigateTo('/connexion'); return; }
  await load();
});
useSeoMeta({ title: () => fr.value ? 'Mon profil — MadaTaobao' : 'Ny momba ahy — MadaTaobao' });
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
          <div class="language-switch" role="group" :aria-label="fr ? 'Choisir la langue' : 'Hisafidy fiteny'">
            <button type="button" :class="{ active: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>
    <main class="page-width profile-main">
      <h1>{{ fr ? 'Mon profil' : 'Ny momba ahy' }}</h1>
      <p v-if="loading" class="profile-muted" role="status">{{ fr ? 'Chargement…' : 'Eo am-pamakiana…' }}</p>
      <section v-else-if="me" class="profile-card">
        <div class="profile-row">
          <span class="profile-label">{{ fr ? 'Nom' : 'Anarana' }}</span>
          <span class="profile-value">{{ me.name || '—' }}</span>
        </div>
        <div class="profile-row">
          <span class="profile-label">{{ fr ? 'E-mail' : 'Mailaka' }}</span>
          <span class="profile-value">
            {{ me.email || '—' }}
            <span v-if="me.email" class="verify-badge" :class="me.emailVerified ? 'is-verified' : 'is-pending'">{{ me.emailVerified ? (fr ? 'Vérifié' : 'Voamarina') : (fr ? 'Non vérifié' : 'Tsy voamarina') }}</span>
          </span>
        </div>
        <div v-if="me.email && !me.emailVerified" class="profile-verify">
          <p class="profile-muted">{{ fr ? 'Confirmez votre adresse pour recevoir le suivi de vos commandes en toute sécurité.' : 'Hamafiso ny adiresinao mba handraisana soa aman-tsara ny fanarahana ny kaomandinao.' }}<!-- MG: à relire --></p>
          <button type="button" class="button button-primary button-small" :disabled="sending" @click="sendVerification">{{ sending ? '…' : (fr ? 'Vérifier mon e-mail' : 'Hamarino ny mailako') }}</button>
          <p v-if="sent" class="signin-notice" role="status">{{ sent }}</p>
          <p v-if="sendError" class="signin-error" role="alert">{{ sendError }}</p>
        </div>
        <div class="profile-row">
          <span class="profile-label">{{ fr ? 'Téléphone' : 'Telefaonina' }}</span>
          <span class="profile-value">{{ me.phone || '—' }}</span>
        </div>
      </section>
      <p v-else class="profile-muted">{{ fr ? 'Impossible de charger votre profil.' : 'Tsy azo jerena ny momba anao.' }}</p>
    </main>
  </div>
</template>
