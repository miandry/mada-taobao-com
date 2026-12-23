<script setup lang="ts">
const props = defineProps<{ locale: 'fr' | 'mg' }>();
const auth = useDesktopAuth();
const fr = computed(() => props.locale !== 'mg');
onMounted(() => { void auth.restore(props.locale); });
</script>

<template>
  <button v-if="auth.signedIn.value" type="button" class="account-link" :title="fr ? 'Se déconnecter' : 'Hivoaka'" @click="auth.logout(locale)"><span class="account-dot" aria-hidden="true">●</span>{{ fr ? 'Connecté · Déconnexion' : 'Tafiditra · Hivoaka' }}</button>
  <NuxtLink v-else class="account-link" to="/connexion">{{ fr ? 'Se connecter' : 'Hiditra' }}</NuxtLink>
</template>
