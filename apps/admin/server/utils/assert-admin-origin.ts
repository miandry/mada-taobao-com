import { createError, getHeader, type H3Event } from 'h3';

export function assertAdminOrigin(event: H3Event): void {
  const config = useRuntimeConfig(event);
  const origin = getHeader(event, 'origin');

  const allowedOrigins = (config.adminOrigins as string[] | undefined) ?? [];

  if (!origin || !allowedOrigins.includes(origin)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden origin',
    });
  }
}
