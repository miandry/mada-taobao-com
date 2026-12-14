export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  try {
    return await $fetch(`${config.apiBaseUrl}/exchange-rates/current`, { headers: { 'x-locale': getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr' }, timeout: 5000, retry: 0 });
  } catch {
    return { success: false, data: null };
  }
});
