export default defineNuxtConfig({
  compatibilityDate: '2026-12-14',
  devtools: { enabled: false },
  runtimeConfig: {
    adminOrigins: (
      process.env.NUXT_ADMIN_ORIGINS ??
      (process.env.NODE_ENV === 'production'
        ? 'https://admin.mada-taobao.com'
        : 'http://127.0.0.1:3003,http://localhost:3003')
    )
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    apiBaseUrl: process.env.NUXT_API_BASE_URL ?? 'http://localhost:3000/api/v1',
    public: {
      storefrontUrl: process.env.NUXT_PUBLIC_STOREFRONT_URL ?? 'http://127.0.0.1:3001',
    },
  },
  app: {
    head: {
      title: 'Administration · MadaTaobao',
      htmlAttrs: { lang: 'fr' },
      meta: [{ name: 'theme-color', content: '#f4f7f3' }, { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' }],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap' },
      ],
    },
  },
});
