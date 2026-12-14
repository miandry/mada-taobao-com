export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const incoming = getQuery(event);
  const locale = incoming.locale === 'mg' ? 'mg' : 'fr';
  const query: Record<string, string> = { page: '1', pageSize: '8' };
  for (const key of ['search', 'categoryId', 'sourcePlatform', 'availability', 'sortBy', 'sortOrder']) {
    const value = incoming[key];
    if (typeof value === 'string' && value.trim()) query[key] = value.trim();
  }
  try {
    return await $fetch(`${config.apiBaseUrl}/products`, {
      query: { ...query, locale },
      headers: { 'x-locale': locale },
      retry: 0,
      timeout: 5000,
    });
  } catch {
    return {
      success: false,
      unavailable: true,
      data: { items: [], pagination: { total: 0 } },
    };
  }
});
