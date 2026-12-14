import { ProductImportService } from './product-import.service.js';

describe('ProductImportService', () => {
  it('records a failed import with a stable error when no authorized provider is configured', async () => {
    const prisma = { productImport: {
      create: vi.fn().mockResolvedValue({ id: 'job-1', status: 'PENDING', platform: 'TAOBAO', sourceUrl: 'https://item.taobao.com/item.htm?id=123456789', createdAt: new Date() }),
      update: vi.fn().mockResolvedValue({ id: 'job-1', status: 'FAILED', errorMessage: 'PRODUCT_PROVIDER_UNAVAILABLE' }),
    } };
    const config = { get: vi.fn().mockReturnValue(undefined) };
    const service = new ProductImportService(prisma as never, config as never);
    const result = await service.create('user-1', { sourceUrl: 'https://item.taobao.com/item.htm?id=123456789' });
    expect(result).toMatchObject({ id: 'job-1', status: 'FAILED', errorCode: 'PRODUCT_PROVIDER_UNAVAILABLE' });
    expect(prisma.productImport.create).toHaveBeenCalledOnce();
  });
});
