import { getRequestContext } from './request-context.js';
import { translate, type MessageKey } from '../i18n/i18n.js';

export function success<T>(data: T, key: MessageKey) {
  const context = getRequestContext();
  return { success: true, code: 'OK', message: translate(context.locale, key), locale: context.locale, requestId: context.requestId, data };
}
