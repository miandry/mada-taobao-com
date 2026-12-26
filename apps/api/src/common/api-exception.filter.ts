import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { getRequestContext } from './request-context.js';
import { translate, type MessageKey } from '../i18n/i18n.js';

const statusKeys: Partial<Record<number, MessageKey>> = {
  400: 'badRequest', 401: 'unauthorized', 403: 'forbidden', 404: 'notFound', 409: 'conflict', 429: 'rateLimited',
};
const codeKeys: Record<string, MessageKey> = {
  AUTH_INVALID_CREDENTIALS: 'invalidCredentials', AUTH_ACCOUNT_UNVERIFIED: 'accountInactive',
  AUTH_UNAUTHORIZED: 'unauthorized', AUTH_FORBIDDEN: 'forbidden', AUTH_INVALID_TOKEN: 'tokenInvalid',
  AUTH_GOOGLE_NOT_CONFIGURED: 'googleNotConfigured', AUTH_FACEBOOK_NOT_CONFIGURED: 'facebookNotConfigured', AUTH_FACEBOOK_SIGNED_REQUEST_INVALID: 'badRequest', AUTH_GOOGLE_STATE_INVALID: 'googleStateInvalid',
  AUTH_ACCOUNT_EXISTS: 'accountExists', AUTH_EMAIL_ALREADY_VERIFIED: 'emailAlreadyVerified', AUTH_EMAIL_MISSING: 'emailMissing', AUTH_DELIVERY_UNAVAILABLE: 'deliveryUnavailable', AUTH_VERIFICATION_INVALID: 'verificationInvalid',
  PRODUCT_NOT_FOUND: 'productNotFound', SUPPLIER_NOT_FOUND: 'supplierNotFound',
  PRODUCT_IMPORT_NOT_FOUND: 'productImportNotFound', PRODUCT_SOURCE_INVALID: 'invalidProductSource',
  PRODUCT_PROVIDER_UNAVAILABLE: 'productProviderUnavailable',
  PRODUCT_TRANSLATIONS_UNVERIFIED: 'productTranslationsRequireReview',
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const error = exception instanceof HttpException ? exception.getResponse() : undefined;
    const code = typeof error === 'object' && error && 'code' in error && typeof error.code === 'string'
      ? error.code : status === 401 ? 'AUTH_UNAUTHORIZED' : status === 403 ? 'AUTH_FORBIDDEN'
      : status === 404 ? 'RESOURCE_NOT_FOUND' : status === 409 ? 'RESOURCE_CONFLICT'
      : status === 400 ? 'REQUEST_INVALID' : status === 429 ? 'RATE_LIMIT_EXCEEDED' : 'SYSTEM_INTERNAL_ERROR';
    const context = getRequestContext();
    if (status >= 500) this.logger.error(`${context.requestId} ${request.method} ${request.path}`, exception instanceof Error ? exception.stack : undefined);
    response.status(status).json({ success: false, code, message: translate(context.locale, codeKeys[code] ?? statusKeys[status] ?? 'internalError'), locale: context.locale, requestId: context.requestId });
  }
}
