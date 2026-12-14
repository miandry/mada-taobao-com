import { AsyncLocalStorage } from 'node:async_hooks';
import type { Locale } from '../i18n/i18n.js';

export interface RequestContext { requestId: string; locale: Locale; explicitLocale?: boolean }
export const requestContext = new AsyncLocalStorage<RequestContext>();
export function getRequestContext(): RequestContext {
  return requestContext.getStore() ?? { requestId: 'unknown', locale: 'fr' };
}
