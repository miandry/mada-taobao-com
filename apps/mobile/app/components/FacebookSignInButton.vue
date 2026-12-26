<script setup lang="ts">
// "Continue with Facebook" button following Meta's brand guidance (Facebook blue, white "f" mark, standard wording).
const props = withDefaults(defineProps<{ locale?: 'fr' | 'mg'; returnTo?: string; label?: string }>(), { locale: 'fr', returnTo: '' });
const enabled = useRuntimeConfig().public.facebookLogin === true;
const text = computed(() => props.label ?? (props.locale === 'mg' ? 'Hiditra amin’ny Facebook' : 'Continuer avec Facebook'));

function remember() {
  const path = props.returnTo || `${location.pathname}${location.search}`;
  // Only same-site paths are kept, so the callback page can never be sent elsewhere.
  if (path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/auth/')) sessionStorage.setItem('mada-facebook-return', path.slice(0, 500));
}
</script>

<template>
  <a v-if="enabled" class="facebook-signin" href="/api/auth/facebook/start" @click="remember">
    <svg class="facebook-signin-mark" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path fill="#fff" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
    </svg>
    <span>{{ text }}</span>
  </a>
</template>

<style scoped>
.facebook-signin { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 16px; border: 1px solid #1877f2; border-radius: 999px; background: #1877f2; color: #fff; font-family: Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 700; line-height: 20px; text-decoration: none; cursor: pointer; transition: background-color .15s, box-shadow .15s; }
.facebook-signin:hover { background: #166fe5; box-shadow: 0 1px 3px rgba(24, 119, 242, .35); }
.facebook-signin:focus-visible { outline: 2px solid #0b57d0; outline-offset: 2px; }
.facebook-signin-mark { flex: none; }
</style>
