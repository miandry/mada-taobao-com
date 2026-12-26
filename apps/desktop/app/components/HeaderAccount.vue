<script setup lang="ts">
// Compact account control: a "Se connecter" link, or an account icon with a small menu once signed in.
const props = defineProps<{ locale: 'fr' | 'mg' }>();
const auth = useDesktopAuth();
const fr = computed(() => props.locale !== 'mg');
const open = ref(false);
const root = ref<HTMLElement | null>(null);
function onDocumentClick(event: MouseEvent) { if (open.value && root.value && !root.value.contains(event.target as Node)) open.value = false; }
function onKey(event: KeyboardEvent) { if (event.key === 'Escape') open.value = false; }
async function signOut() { open.value = false; await auth.logout(props.locale); }
onMounted(() => { void auth.restore(props.locale); document.addEventListener('click', onDocumentClick); document.addEventListener('keydown', onKey); });
onBeforeUnmount(() => { document.removeEventListener('click', onDocumentClick); document.removeEventListener('keydown', onKey); });
</script>

<template>
  <div ref="root" class="account-control">
    <template v-if="auth.signedIn.value">
      <button type="button" class="account-icon" :aria-label="fr ? 'Mon compte' : 'Ny kaontiko'" :aria-expanded="open" aria-haspopup="menu" @click="open = !open">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M5 19.5c1.2-3.4 3.9-5 7-5s5.8 1.6 7 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
        <i class="account-online" aria-hidden="true"></i>
      </button>
      <div v-if="open" class="account-menu" role="menu">
        <p class="account-menu-state">{{ fr ? 'Connecté' : 'Tafiditra' }}</p>
        <NuxtLink role="menuitem" to="/profil" @click="open = false">{{ fr ? 'Mon profil' : 'Ny momba ahy' }}</NuxtLink>
        <NuxtLink role="menuitem" to="/panier" @click="open = false">{{ fr ? 'Mon panier' : 'Ny haronako' }}</NuxtLink>
        <NuxtLink role="menuitem" to="/favoris" @click="open = false">{{ fr ? 'Mes favoris' : 'Ny tiako' }}</NuxtLink>
        <NuxtLink role="menuitem" to="/produits" @click="open = false">{{ fr ? 'Produits' : 'Vokatra' }}</NuxtLink>
        <NuxtLink role="menuitem" to="/commandes" @click="open = false">{{ fr ? 'Mes commandes' : 'Ny kaomandiko' }}</NuxtLink>
        <a v-if="auth.isAdmin.value" role="menuitem" href="https://admin.mada-taobao.com" target="_blank" rel="noopener" @click="open = false">⚙ Administration</a>
        <button type="button" role="menuitem" @click="signOut">{{ fr ? 'Se déconnecter' : 'Hivoaka' }}</button>
      </div>
    </template>
    <NuxtLink v-else class="account-link" to="/connexion" :aria-label="fr ? 'Connexion' : 'Hiditra'">
      <svg class="account-link-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M5 19.5c1.2-3.4 3.9-5 7-5s5.8 1.6 7 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
      <span class="account-link-label">{{ fr ? 'Connexion' : 'Hiditra' }}</span>
    </NuxtLink>
  </div>
</template>
