export default defineNuxtConfig({
  compatibilityDate: '2026-12-14',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  runtimeConfig: {
    apiBaseUrl: process.env.NUXT_API_BASE_URL ?? 'http://localhost:3000/api/v1',
    hioBuyApiKey: process.env.HIOBUY_API_KEY ?? '',
    hioBuyApiBaseUrl: 'https://api.hiobuy.com',
    // Facebook sign-in is hidden until the Meta app is live: set NUXT_PUBLIC_FACEBOOK_LOGIN=true to show it.
    public: { facebookLogin: process.env.NUXT_PUBLIC_FACEBOOK_LOGIN === 'true' },
    captureSecret: process.env.NUXT_CAPTURE_SECRET ?? '',
  },
  app: {
    head: {
      title: 'MadaTaobao — Achetez en Chine, payez en Ariary',
      htmlAttrs: { lang: 'fr' },
      meta: [
        { name: 'description', content: 'Achetez sur Taobao et 1688 avec MadaTaobao. Un accompagnement en français et en malagasy, un devis en Ariary et un suivi clair jusqu’à Madagascar.' },
        { name: 'theme-color', content: '#087f78' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/icons/icon.svg' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap' },
      ],
    },
  },
});
