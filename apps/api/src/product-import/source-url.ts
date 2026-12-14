import { BadRequestException } from '@nestjs/common';
import { SourcePlatform } from '../../generated/prisma/client.js';

export interface ParsedProductSource { platform: SourcePlatform; sourceUrl: string; externalProductId: string }
const platformForHost = (host: string): SourcePlatform | undefined => {
  const hostname = host.toLowerCase().replace(/\.$/, '');
  if (hostname === 'taobao.com' || hostname.endsWith('.taobao.com')) return SourcePlatform.TAOBAO;
  if (hostname === 'tmall.com' || hostname.endsWith('.tmall.com')) return SourcePlatform.TMALL;
  if (hostname === '1688.com' || hostname.endsWith('.1688.com')) return SourcePlatform.ALIBABA_1688;
  return undefined;
};

export function parseProductSource(value: string): ParsedProductSource {
  try {
    const url = new URL(value);
    const platform = platformForHost(url.hostname);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !platform) throw new Error('Unsupported source');
    const id = url.searchParams.get('id') ?? url.pathname.match(/(?:item\/)?(\d{5,30})(?:\.html?)?$/i)?.[1];
    if (!id || !/^\d{5,30}$/.test(id)) throw new Error('Missing external product identifier');
    const canonical = new URL(`${url.origin}${url.pathname}`);
    if (url.searchParams.has('id')) canonical.searchParams.set('id', id);
    return { platform, sourceUrl: canonical.toString(), externalProductId: id };
  } catch {
    throw new BadRequestException({ code: 'PRODUCT_SOURCE_INVALID' });
  }
}
