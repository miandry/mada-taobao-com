<script setup lang="ts">
// Public "data deletion instructions" page (Meta for Developers asks for one). Server-rendered, no sign-in.
type Locale = 'fr' | 'mg';
// TODO: replace with the real support address once confirmed.
const SUPPORT_EMAIL = 'support@mada-taobao.com';
const locale = useState<Locale>('mada-locale', () => 'fr');
const fr = computed(() => locale.value !== 'mg');

function setLocale(value: Locale) {
  locale.value = value;
  localStorage.setItem('mada-locale', value);
  document.documentElement.lang = value;
}
onMounted(() => { const saved = localStorage.getItem('mada-locale'); if (saved === 'fr' || saved === 'mg') setLocale(saved); });

useSeoMeta({
  title: () => fr.value ? 'Supprimer vos données · MadaTaobao' : 'Famafana ny angona · MadaTaobao',
  description: 'Comment supprimer les données liées à votre connexion Facebook ou Google sur MadaTaobao.',
  robots: 'index, follow',
});
</script>

<template>
  <div class="signin-page">
    <header class="site-header">
      <div class="header-inner page-width">
        <NuxtLink class="brand" to="/" aria-label="MadaTaobao accueil">
          <span class="brand-mark"><span></span><span></span><span></span></span>
          <span class="brand-word">mada<span>taobao</span></span>
        </NuxtLink>
        <div class="header-actions">
          <div class="language-switch" role="group" :aria-label="fr ? 'Choisir la langue' : 'Hisafidy fiteny'">
            <button type="button" :class="{ active: locale === 'fr' }" :aria-pressed="locale === 'fr'" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" :aria-pressed="locale === 'mg'" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>
    <main class="signin-main page-width">
      <article class="signin-card legal-card">
        <template v-if="fr">
          <h1>Supprimer vos données</h1>
          <p class="signin-lead">Quand vous vous connectez avec Facebook ou Google, MadaTaobao garde seulement votre identifiant chez ce service, votre nom et votre adresse e-mail (si elle est fournie).</p>
          <h2>Supprimer le lien avec Facebook</h2>
          <ol>
            <li>Sur Facebook, ouvrez <strong>Paramètres et confidentialité → Paramètres</strong>.</li>
            <li>Allez dans <strong>Sécurité et connexion → Apps et sites web</strong> (ou « Intégrations professionnelles »).</li>
            <li>Choisissez <strong>MadaTaobao</strong>, puis <strong>Supprimer</strong>.</li>
          </ol>
          <p>Facebook nous prévient automatiquement : le lien est supprimé et vous recevez un code de confirmation. Vous pouvez le consulter sur la page <NuxtLink to="/donnees-facebook">Données Facebook</NuxtLink>.</p>
          <h2>Supprimer tout votre compte</h2>
          <p>Écrivez-nous à <a :href="`mailto:${SUPPORT_EMAIL}`">{{ SUPPORT_EMAIL }}</a> depuis l'adresse de votre compte, avec l'objet « Suppression de compte ». Nous supprimons votre compte et vos données personnelles sous 30 jours, sauf ce que la loi nous oblige à garder (factures, par exemple).</p>
        </template>
        <template v-else>
          <h1>Famafana ny angona</h1>
          <p class="signin-lead">Rehefa miditra amin'ny Facebook na Google ianao, ny MadaTaobao dia mitahiry ny famantarana anao ao amin'io sehatra io, ny anaranao ary ny mailakao (raha omena) ihany.</p>
          <h2>Fafao ny rohy amin'ny Facebook</h2>
          <ol>
            <li>Ao amin'ny Facebook, sokafy ny <strong>Paramètres et confidentialité → Paramètres</strong>.</li>
            <li>Mankanesa any amin'ny <strong>Sécurité et connexion → Apps et sites web</strong>.</li>
            <li>Safidio ny <strong>MadaTaobao</strong>, avy eo <strong>Supprimer</strong>.</li>
          </ol>
          <p>Ampahafantarin'ny Facebook ho azy izahay : voafafa ny rohy ary mahazo kaody fanamarinana ianao. Azonao jerena ao amin'ny pejy <NuxtLink to="/donnees-facebook">Angona Facebook</NuxtLink> izany.</p>
          <h2>Fafao ny kaontinao manontolo</h2>
          <p>Soraty aminay ny <a :href="`mailto:${SUPPORT_EMAIL}`">{{ SUPPORT_EMAIL }}</a> avy amin'ny mailaky ny kaontinao, lohateny « Famafana kaonty ». Fafanay ao anatin'ny 30 andro ny kaontinao sy ny angona manokana, afa-tsy izay tsy maintsy tazonina araka ny lalàna (faktiora, ohatra).</p>
        </template>
      </article>
    </main>
  </div>
</template>
