import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import { normalizeLocale, negotiateAcceptLanguage } from '../i18n/i18n.js';
import { requestContext } from './request-context.js';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const supplied = req.header('x-request-id');
    const requestId = supplied && /^[a-zA-Z0-9._:-]{1,80}$/.test(supplied) ? supplied : randomUUID();
    const queryLocale = typeof req.query.locale === 'string' ? req.query.locale : undefined;
    const explicit = normalizeLocale(req.header('x-locale') ?? queryLocale);
    const locale = explicit ?? negotiateAcceptLanguage(req.header('accept-language')) ?? 'fr';
    res.setHeader('x-request-id', requestId);
    requestContext.run({ requestId, locale, explicitLocale: Boolean(explicit) }, next);
  }
}
