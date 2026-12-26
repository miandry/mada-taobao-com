<script setup lang="ts">
const props = defineProps<{ token: string }>();
const emit = defineEmits<{ (e: 'signout'): void }>();
const open = ref(false);
const profileOpen = ref(false);
const root = ref<HTMLElement | null>(null);
const me = ref<{ email?: string | null; phone?: string | null; roles?: { role: string }[]; profile?: { displayName?: string | null; firstName?: string | null; lastName?: string | null } | null } | null>(null);
const name = computed(() => {
  const p = me.value?.profile;
  return p?.displayName || [p?.firstName, p?.lastName].filter(Boolean).join(' ') || me.value?.email || me.value?.phone || 'Administrateur';
});
async function load() {
  if (!props.token) { me.value = null; return; }
  try {
    const res = await $fetch<{ data: typeof me.value }>('/api/auth/me', { headers: { authorization: `Bearer ${props.token}` } });
    me.value = res.data;
  } catch { me.value = null; }
}
function onDoc(e: Event) { if (root.value && !root.value.contains(e.target as Node)) open.value = false; }
onMounted(() => document.addEventListener('click', onDoc));
onBeforeUnmount(() => document.removeEventListener('click', onDoc));
watch(() => props.token, (t) => { open.value = false; profileOpen.value = false; if (t) load(); else me.value = null; }, { immediate: true });
</script>

<template>
  <div v-if="token" ref="root" class="aum">
    <span class="aum-welcome">Bienvenue, <b>{{ name }}</b></span>
    <button type="button" class="aum-btn" aria-label="Menu utilisateur" aria-haspopup="menu" :aria-expanded="open" @click.stop="open = !open">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
    </button>
    <div v-if="open" class="aum-menu" role="menu">
      <button type="button" role="menuitem" @click="profileOpen = true; open = false">Profil</button>
      <button type="button" role="menuitem" class="danger" @click="open = false; emit('signout')">Se déconnecter</button>
    </div>
    <div v-if="profileOpen" class="aum-modal" @click.self="profileOpen = false">
      <div class="aum-card" role="dialog" aria-label="Profil">
        <h3>Profil</h3>
        <dl>
          <dt>Nom</dt><dd>{{ name }}</dd>
          <dt v-if="me?.email">E-mail</dt><dd v-if="me?.email">{{ me.email }}</dd>
          <dt v-if="me?.phone">Téléphone</dt><dd v-if="me?.phone">{{ me.phone }}</dd>
          <dt v-if="me?.roles?.length">Rôle</dt><dd v-if="me?.roles?.length">{{ me.roles.map((r) => r.role).join(', ') }}</dd>
        </dl>
        <button type="button" class="aum-close" @click="profileOpen = false">Fermer</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.aum{margin-left:auto;display:flex;align-items:center;gap:6px;position:relative}
.aum-welcome{font-size:13px;color:#587064;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px}
.aum-welcome b{color:#17322a}
.aum-btn{width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:#17322a;cursor:pointer}
.aum-btn:hover{background:#eef3ef}
.aum-menu{position:absolute;right:0;top:calc(100% + 6px);min-width:170px;background:#fff;border:1px solid #dfe7e2;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.12);padding:6px;z-index:60;display:flex;flex-direction:column}
.aum-menu button{border:0;background:transparent;text-align:left;padding:10px 12px;border-radius:8px;font-size:14px;cursor:pointer;color:#17322a}
.aum-menu button:hover{background:#eef3ef}
.aum-menu .danger{color:#b3261e}
.aum-modal{position:fixed;inset:0;background:rgba(0,0,0,.35);display:grid;place-items:center;z-index:100;padding:16px}
.aum-card{background:#fff;border-radius:14px;padding:20px;width:100%;max-width:360px}
.aum-card h3{margin:0 0 12px}
.aum-card dt{font-size:12px;color:#718079;margin-top:8px}
.aum-card dd{margin:2px 0 0;font-weight:600;word-break:break-all}
.aum-close{margin-top:16px;width:100%;padding:10px;border:0;border-radius:10px;background:#17322a;color:#fff;font-weight:700;cursor:pointer}
@media (max-width:640px){.aum-welcome{display:none}}
</style>
