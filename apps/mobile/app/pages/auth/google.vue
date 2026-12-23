<script setup lang="ts">
// Return page of Google sign-in: trades the one-time code, then goes back to where the user was.
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const accessToken = useState<string>('mada-mobile-access-token', () => '');
const status = ref<'working' | 'error'>('working');
const reason = ref('failed');
const fr = computed(() => locale.value !== 'mg');
const messages: Record<string, [string, string]> = {
  cancelled: ['Connexion annulée.', 'Nofoanana ny fidirana.'],
  not_configured: ['La connexion avec Google n’est pas encore disponible.', 'Mbola tsy azo ampiasaina ny fidirana amin’ny Google.'],
  email_unverified: ['Votre adresse Gmail n’est pas vérifiée par Google.', 'Tsy voamarin’ny Google ny adiresy Gmail-nao.'],
  email_in_use: ['Un compte existe déjà avec cette adresse. Connectez-vous avec votre mot de passe.', 'Efa misy kaonty amin’io adiresy io. Midira amin’ny tenimiafinao.'],
  account_inactive: ['Ce compte n’est pas actif.', 'Tsy mavitrika ity kaonty ity.'],
  state_invalid: ['La demande a expiré. Recommencez.', 'Tapitra ny fangatahana. Avereno indray.'],
  failed: ['La connexion avec Google a échoué. Réessayez.', 'Tsy nety ny fidirana amin’ny Google. Andramo indray.'],
};
const message = computed(() => (messages[reason.value] ?? messages.failed!)[fr.value ? 0 : 1]);

function returnPath() {
  const saved = sessionStorage.getItem('mada-google-return') || '';
  sessionStorage.removeItem('mada-google-return');
  return saved.startsWith('/') && !saved.startsWith('//') ? saved : '/';
}

onMounted(async () => {
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') locale.value = saved;
  const params = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, '', location.pathname); // the one-time code never stays in the address bar or history
  const code = params.get('code');
  if (!code) { reason.value = params.get('error') || 'failed'; status.value = 'error'; return; }
  try {
    const result = await $fetch<{ data: { accessToken: string } }>('/api/auth/google/exchange', { method: 'POST', body: { code }, headers: { 'x-locale': locale.value } });
    accessToken.value = result.data.accessToken;
    const path = returnPath();
    await navigateTo(path === '/' ? { path: '/', query: { tab: 'account' } } : path, { replace: true });
  } catch {
    reason.value = 'state_invalid';
    status.value = 'error';
  }
});

useSeoMeta({ title: 'Google · MadaTaobao', robots: 'noindex' });
</script>

<template>
  <main class="google-return" aria-live="polite">
    <div v-if="status === 'working'" class="google-return-card"><span class="spinner" aria-hidden="true"></span><p>{{ fr ? 'Connexion avec Google…' : 'Miditra amin’ny Google…' }}</p></div>
    <div v-else class="google-return-card">
      <h1>{{ fr ? 'Connexion impossible' : 'Tsy afaka niditra' }}</h1>
      <p>{{ message }}</p>
      <GoogleSignInButton v-if="reason !== 'not_configured' && reason !== 'account_inactive'" :locale="locale" :label="fr ? 'Réessayer avec Google' : 'Andramo indray amin’ny Google'" return-to="/?tab=account" />
      <NuxtLink class="google-return-back" :to="{ path: '/', query: { tab: 'account' } }">{{ fr ? 'Retour à mon compte' : 'Hiverina amin’ny kaontiko' }}</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.google-return { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f8fbf8; }
.google-return-card { width: 100%; max-width: 380px; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 28px 22px; border: 1px solid #e4ebe6; border-radius: 18px; background: #fff; text-align: center; color: #102a21; }
.google-return-card h1 { margin: 0; font-size: 20px; }
.google-return-card p { margin: 0; color: #718079; font-size: 14px; line-height: 1.5; }
.google-return-back { color: #08764f; font-size: 14px; font-weight: 700; }
.spinner { width: 28px; height: 28px; border: 3px solid #d9f6e4; border-top-color: #08764f; border-radius: 50%; animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 2.4s; } }
</style>
