export default defineEventHandler(async (event) => {
  assertAdminOrigin(event);
  const config = useRuntimeConfig(event);
  const refreshToken = getCookie(event, 'mada_refresh');

  if (!refreshToken) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Session expired',
    });
  }

  const locale = getHeader(event, 'x-locale') === 'mg' ? 'mg' : 'fr';

  try {
    const result = await $fetch<{
      success: boolean;
      data: {
        accessToken: string;
        refreshToken: string;
        expiresIn: number;
      };
    }>(`${config.apiBaseUrl}/auth/refresh`, {
      method: 'POST',
      body: { refreshToken },
      headers: { 'x-locale': locale },
      retry: 0,
      timeout: 8000,
    });

    setCookie(event, 'mada_refresh', result.data.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 60 * 60 * 24 * 30,
    });

    return {
      success: result.success,
      data: {
        accessToken: result.data.accessToken,
        expiresIn: result.data.expiresIn,
      },
    };
  } catch (error: any) {
    if (error?.statusCode === 401 || error?.status === 401) {
      deleteCookie(event, 'mada_refresh', { path: '/api/auth' });
    }
    throw error;
  }
});
