import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { VerificationChannel } from '../../generated/prisma/client.js';
import type { Locale } from '../i18n/i18n.js';

@Injectable()
export class AuthMessageDeliveryService {
  private readonly logger = new Logger(AuthMessageDeliveryService.name);
  constructor(private readonly config: ConfigService) {}

  assertReady(): void {
    const endpoint = this.config.get<string>('MESSAGE_DELIVERY_URL');
    const appUrl = this.config.get<string>('PUBLIC_APP_URL');
    const token = this.config.get<string>('MESSAGE_DELIVERY_TOKEN');
    try {
      const provider = new URL(endpoint ?? '');
      const frontend = new URL(appUrl ?? '');
      const local = (url: URL) => url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      if ((!local(provider) && provider.protocol !== 'https:') || (!local(frontend) && frontend.protocol !== 'https:')) throw new Error('HTTPS required');
    } catch {
      throw new ServiceUnavailableException({ code: 'AUTH_DELIVERY_UNAVAILABLE' });
    }
    if (!token) throw new ServiceUnavailableException({ code: 'AUTH_DELIVERY_UNAVAILABLE' });
  }

  async send(channel: VerificationChannel, recipient: string, locale: Locale, template: 'account-verification' | 'phone-verification' | 'password-reset', link: string): Promise<void> {
    const endpoint = this.config.get<string>('MESSAGE_DELIVERY_URL');
    const token = this.config.get<string>('MESSAGE_DELIVERY_TOKEN');
    if (!endpoint || !token) {
      this.logger.warn(`Authentication message not delivered (${template}): message provider is not configured`);
      return;
    }
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ channel, recipient, locale, template, link }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) this.logger.error(`Authentication message delivery failed (${template}); provider status ${response.status}`);
    } catch {
      this.logger.error(`Authentication message delivery failed (${template}); provider unavailable`);
    }
  }
}
