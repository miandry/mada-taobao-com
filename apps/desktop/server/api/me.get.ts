export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const r: any = await $fetch(`${config.apiBaseUrl}/users/me`, { headers: { authorization: getHeader(event, 'authorization') ?? '' }, retry: 0, timeout: 8000 }).catch(() => null);
  const roles: string[] = (r?.data?.roles ?? []).map((x: any) => x.role);
  const pr = r?.data?.profile ?? {};
  const name = (pr.displayName || [pr.firstName, pr.lastName].filter(Boolean).join(' ') || '').trim();
  let phone = String(r?.data?.phone ?? '').replace(/[\s.-]/g, '');
  if (phone.startsWith('+261')) phone = '0' + phone.slice(4); else if (phone.startsWith('261')) phone = '0' + phone.slice(3);
  return { isAdmin: roles.includes('ADMIN') || roles.includes('SUPER_ADMIN'), phone, name, email: r?.data?.email ?? null, emailVerified: Boolean(r?.data?.emailVerifiedAt), signedIn: Boolean(r?.data?.id) };
});
