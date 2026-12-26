<script setup lang="ts">
// Landing page of the e-mail confirmation link: /verify-account#token=… (the token stays in the fragment, never sent to servers in the URL).
type Locale = 'fr' | 'mg';
const locale = useState<Locale>('mada-locale', () => 'fr');
const fr = computed(() => locale.value === 'fr');
const state = ref<'working' | 'done' | 'invalid' | 'error'>('working');

onMounted(async () => {
  const s = localStorage.getItem('mada-locale'); if (s === 'fr' || s === 'mg') locale.value = s;
  const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? '';
  history.replaceState(null, '', location.pathname);
  if (!token) { state.value = 'invalid'; return; }
  try { await $fetch('/api/auth/verify', { method: 'POST', body: { token } }); state.value = 'done'; }
  catch (cause: any) { state.value = String(cause?.data?.statusMessage || '') === 'AUTH_VERIFICATION_INVALID' ? 'invalid' : 'error'; }
});
useSeoMeta({ title: () => fr.value ? 'Vérification de l’e-mail — MadaTaobao' : 'Fanamarinana mailaka — MadaTaobao', robots: 'noindex' });
</script>

<template>
  <main class="page-width signin-main">
    <section class="signin-card" aria-live="polite">
      <template v-if="state === 'working'">
        <h1>{{ fr ? 'Vérification…' : 'Eo am-panamarinana…' }}</h1>
      </template>
      <template v-else-if="state === 'done'">
        <h1>{{ fr ? 'Adresse e-mail vérifiée' : 'Voamarina ny mailaka' }}</h1>
        <p class="signin-lead">{{ fr ? 'Merci, votre adresse est confirmée.' : 'Misaotra, voamafy ny adiresinao.' }}<!-- MG: à relire --></p>
        <NuxtLink class="button button-primary" to="/profil">{{ fr ? 'Voir mon profil' : 'Hijery ny momba ahy' }}</NuxtLink>
      </template>
      <template v-else>
        <h1>{{ state === 'invalid' ? (fr ? 'Lien expiré ou invalide' : 'Lany daty na tsy mety ny rohy') : (fr ? 'Vérification impossible' : 'Tsy vita ny fanamarinana') }}</h1>
        <p class="signin-lead">{{ state === 'invalid'
          ? (fr ? 'Demandez un nouveau lien depuis votre profil.' : 'Angataho rohy vaovao avy amin’ny pejy momba anao.')
          : (fr ? 'Réessayez dans un instant.' : 'Andramo indray afaka kelikely.') }}<!-- MG: à relire --></p>
        <NuxtLink class="button button-primary" to="/profil">{{ fr ? 'Aller à mon profil' : 'Hankany amin’ny momba ahy' }}</NuxtLink>
      </template>
    </section>
  </main>
</template>
