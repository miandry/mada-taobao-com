<script setup lang="ts">
// "Continue with Google" button following Google's sign-in branding (white, standard G mark, standard wording).
const props = withDefaults(defineProps<{ locale?: 'fr' | 'mg'; returnTo?: string; label?: string }>(), { locale: 'fr', returnTo: '' });
const text = computed(() => props.label ?? (props.locale === 'mg' ? 'Hiditra amin’ny Google' : 'Continuer avec Google'));

function remember() {
  const path = props.returnTo || `${location.pathname}${location.search}`;
  // Only same-site paths are kept, so the callback page can never be sent elsewhere.
  if (path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/auth/google')) sessionStorage.setItem('mada-google-return', path.slice(0, 500));
}
</script>

<template>
  <a class="google-signin" href="/api/auth/google/start" @click="remember">
    <svg class="google-signin-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
    <span>{{ text }}</span>
  </a>
</template>

<style scoped>
.google-signin { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 16px; border: 1px solid #747775; border-radius: 999px; background: #fff; color: #1f1f1f; font-family: Roboto, Arial, sans-serif; font-size: 14px; font-weight: 500; line-height: 20px; text-decoration: none; cursor: pointer; transition: background-color .15s, box-shadow .15s; }
.google-signin:hover { background: #f8faff; box-shadow: 0 1px 2px #3c40434d, 0 1px 3px 1px #3c404326; }
.google-signin:focus-visible { outline: 2px solid #0b57d0; outline-offset: 2px; }
.google-signin-mark { flex: none; }
</style>
