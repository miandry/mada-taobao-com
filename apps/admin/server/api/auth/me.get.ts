export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const authorization = getHeader(event, 'authorization');
  if (!authorization?.startsWith('Bearer ')) throw createError({ statusCode: 401, statusMessage: 'Sign in with an administrator account.' });
  return await $fetch(`${config.apiBaseUrl}/users/me`, { headers: { authorization }, timeout: 8000, retry: 0 });
});
