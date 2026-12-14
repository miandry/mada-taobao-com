import { BadRequestException } from '@nestjs/common';
import { parseProductSource } from './source-url.js';

describe('product source URL policy', () => {
  it('accepts HTTPS product links from approved marketplaces and extracts their IDs', () => {
    expect(parseProductSource('https://item.taobao.com/item.htm?id=123456789')).toMatchObject({ platform: 'TAOBAO', externalProductId: '123456789' });
    expect(parseProductSource('https://detail.1688.com/offer/123456789012.html')).toMatchObject({ platform: 'ALIBABA_1688', externalProductId: '123456789012' });
    expect(parseProductSource('https://detail.tmall.com/item.htm?id=123456789')).toMatchObject({ platform: 'TMALL', externalProductId: '123456789' });
  });

  it.each(['http://item.taobao.com/item.htm?id=123456789', 'https://taobao.com.attacker.test/item.htm?id=123456789', 'https://user:pass@taobao.com/item.htm?id=123456789'])('rejects unsafe or unsupported source URL %s', (url) => {
    expect(() => parseProductSource(url)).toThrow(BadRequestException);
  });
});
