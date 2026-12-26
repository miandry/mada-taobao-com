<script setup lang="ts">
const route = useRoute();
const open = ref(false);
const storefrontUrl = useRuntimeConfig().public.storefrontUrl as string;
const items = [
  { to: '/admin/exchange-rate', label: 'Taux RMB / Ariary', icon: '¥' },
  { to: '/admin/shipping', label: 'Transport', icon: '🚢' },
  { to: '/admin/orders', label: 'Commandes', icon: '📦' },
  { to: '/admin/payment-settings', label: 'Paiement', icon: '💳' },
  { to: '/admin/ai', label: 'IA', icon: '🤖' },
];
watch(() => route.path, () => { open.value = false; });
</script>

<template>
  <div class="adm-shell">
    <button class="adm-burger" type="button" aria-label="Menu" @click="open = !open">☰</button>
    <div v-if="open" class="adm-backdrop" @click="open = false" />
    <aside class="adm-side" :class="{ open }">
      <a class="adm-brand" :href="storefrontUrl">Mada<span>Taobao</span></a>
      <small class="adm-sub">Administration</small>
      <nav>
        <NuxtLink v-for="item in items" :key="item.to" :to="item.to" class="adm-link" active-class="active">
          <span class="adm-ico">{{ item.icon }}</span>{{ item.label }}
        </NuxtLink>
      </nav>
      <a class="adm-link adm-store" :href="storefrontUrl"><span class="adm-ico">↗</span>Voir la boutique</a>
    </aside>
    <div class="adm-main"><slot /></div>
  </div>
</template>

<style>
body{margin:0}
html,body{max-width:100%;overflow-x:hidden}
.adm-shell{overflow-x:hidden}
input,select,textarea{font-size:16px}
.adm-shell{min-height:100vh;background:#f4f7f3;font-family:'DM Sans',Arial,sans-serif}
.adm-side{position:fixed;inset:0 auto 0 0;width:240px;display:flex;flex-direction:column;gap:6px;padding:22px 14px;background:#fff;border-right:1px solid #e3ebe4;z-index:50;box-sizing:border-box}
.adm-brand{display:flex;align-items:center;height:64px;margin:-22px -14px 6px;padding:0 24px;border-bottom:1px solid #e3ebe4;font:800 20px Manrope,Arial,sans-serif;color:#17372e;text-decoration:none}
.adm-brand span{color:#087f78}
.adm-sub{padding:6px 10px 10px;color:#718079;font-size:11px;letter-spacing:1px;text-transform:uppercase}
.adm-side nav{display:grid;gap:4px}
.adm-link{display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:10px;color:#43584d;font-size:14px;font-weight:700;text-decoration:none}
.adm-link:hover{background:#eef5ef}
.adm-link.active{background:#e3f4ee;color:#087f78}
.adm-ico{width:22px;text-align:center}
.adm-store{margin-top:auto;color:#718079}
.adm-main{margin-left:240px;min-width:0}
.adm-main header{height:64px!important;box-sizing:border-box;position:sticky!important;top:0;z-index:40;background:#fff}
.adm-main header>a{display:none}
.adm-burger,.adm-backdrop{display:none}
@media(max-width:860px){
  .adm-side{transform:translateX(-100%);transition:transform .2s;box-shadow:0 0 30px #0003}
  .adm-side.open{transform:none}
  .adm-main{margin-left:0}
  .adm-main header{padding-left:60px!important}
  .adm-burger{display:block;position:fixed;top:14px;left:12px;z-index:60;width:38px;height:36px;border:1px solid #d5e2d8;border-radius:8px;background:#fff;font-size:18px;cursor:pointer}
  .adm-backdrop{display:block;position:fixed;inset:0;background:#0006;z-index:45}
}
</style>

<style>
.adm-loader{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:50vh;color:#6b7280;font-size:14px}
.adm-spin{width:34px;height:34px;border:3px solid #e5e7eb;border-top-color:#ff5000;border-radius:50%;animation:adm-spin .8s linear infinite}
@keyframes adm-spin{to{transform:rotate(360deg)}}
</style>
