export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const r: any = await $fetch(`${config.apiBaseUrl}/users/me`, { headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch(() => null);
  const roles: string[] = (r?.data?.roles ?? []).map((x: any) => x.role);
  return { isAdmin: roles.includes('ADMIN') || roles.includes('SUPER_ADMIN') };
});
