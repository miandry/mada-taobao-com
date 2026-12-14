import { BadRequestException } from '@nestjs/common';
import { ProductsService } from './products.service.js';

describe('ProductsService curation', () => {
  it('blocks publication until both French and Malagasy translations are reviewed', async () => {
    const prisma = {
      product: { findFirst: vi.fn().mockResolvedValue({ id: 'product-1' }) },
      productTranslation: { count: vi.fn().mockResolvedValue(1) },
    };
    const service = new ProductsService(prisma as never);
    await expect(service.setCurationStatus('admin-1', 'product-1', 'VERIFIED')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productTranslation.count).toHaveBeenCalledOnce();
  });
});
