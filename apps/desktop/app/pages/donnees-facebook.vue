<script setup lang="ts">
// Status page Meta links to after a "delete my data" request (see POST /auth/facebook/data-deletion).
const route = useRoute();
const locale = useState<'fr' | 'mg'>('mada-locale', () => 'fr');
const fr = computed(() => locale.value !== 'mg');
const code = computed(() => { const value = String(route.query.code ?? ''); return /^[\w-]{8,40}$/.test(value) ? value : ''; });
onMounted(() => { const saved = localStorage.getItem('mada-locale'); if (saved === 'fr' || saved === 'mg') locale.value = saved; });
useSeoMeta({ title: 'Données Facebook · MadaTaobao', robots: 'noindex' });
</script>

<template>
  <main class="fb-data">
    <div class="fb-data-card">
      <h1>{{ fr ? 'Données Facebook supprimées' : 'Voafafa ny angona Facebook' }}</h1>
      <p>{{ fr ? 'Le lien entre votre compte Facebook et MadaTaobao a été supprimé.' : 'Voafafa ny rohy eo amin’ny kaonty Facebook-nao sy MadaTaobao.' }}</p>
      <p v-if="code">{{ fr ? 'Code de confirmation' : 'Kaody fanamarinana' }} : <strong>{{ code }}</strong></p>
      <NuxtLink to="/">{{ fr ? 'Retour à l’accueil' : 'Hiverina amin’ny fandraisana' }}</NuxtLink>
    </div>
  </main>
</template>

<style scoped>
.fb-data { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: var(--paper); }
.fb-data-card { max-width: 440px; display: flex; flex-direction: column; gap: 12px; padding: 28px; border: 1px solid var(--line); border-radius: 18px; background: #fff; color: var(--ink); }
.fb-data-card h1 { margin: 0; font-size: 22px; }
.fb-data-card p { margin: 0; color: var(--muted); }
.fb-data-card a { color: var(--teal); font-weight: 700; }
</style>
