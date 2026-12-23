import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Prisma } from '../../generated/prisma/client.js';
import {
  CurrencyCode,
  LedgerAccountCode,
  LedgerEntryType,
  PaymentMethod,
  RoleType,
  SourcePlatform,
} from '../../generated/prisma/enums.js';
import { PrismaService } from './prisma.service.js';

const EXPECTED_MODELS = [
  // A. User Management (8)
  'User',
  'UserProfile',
  'UserAddress',
  'UserRole',
  'UserSession',
  'RefreshToken',
  'UserVerification',
  'PasswordReset',
  'UserIdentity',
  'OAuthLoginState',
  'OAuthExchangeCode',
  // B. Product Management (9)
  'Supplier',
  'ProductCategory',
  'Product',
  'ProductTranslation',
  'ProductImage',
  'ProductVariant',
  'ProductAttribute',
  'ProductSource',
  'ProductImport',
  // C. Cart Management (3)
  'Cart',
  'CartItem',
  'CartItemVariant',
  // D. Order Management (5)
  'Order',
  'OrderItem',
  'OrderStatusHistory',
  'OrderNote',
  'OrderDocument',
  // E. Financial Management (8)
  'Currency',
  'ExchangeRate',
  'FeeConfiguration',
  'PriceQuote',
  'Payment',
  'PaymentTransaction',
  'Refund',
  'FinancialLedgerEntry',
  // F. Warehouse Management (8)
  'Warehouse',
  'PackageConsolidation',
  'WarehousePackage',
  'WarehousePackageItem',
  'WarehousePhoto',
  'QualityControl',
  'PackageMeasurement',
  'WarehouseEvent',
  // G. Shipping Management (6)
  'ShippingCarrier',
  'ShippingRate',
  'DeliveryAddress',
  'Shipment',
  'ShipmentItem',
  'ShippingTrackingEvent',
  // H. Notification Management (3)
  'NotificationTemplate',
  'NotificationPreference',
  'Notification',
  // I. Audit & System Management (4)
  'AuditLog',
  'SystemSetting',
  'Integration',
  'WebhookEvent',
] as const;

describe('MadaTaobao Prisma Schema & Database Architecture Integrity', () => {
  const schemaPath = resolve(import.meta.dirname, '../../prisma/schema.prisma');
  const schemaSource = readFileSync(schemaPath, 'utf8');

  it('registers all 57 domain models in generated Prisma.ModelName and PrismaService', () => {
    const modelNames = Object.values(Prisma.ModelName);
    expect(modelNames).toHaveLength(57);
    for (const model of EXPECTED_MODELS) {
      expect(modelNames).toContain(model);
    }
    expect(modelNames).not.toContain('Wallet');

    const service = new PrismaService({
      get: () => 'postgresql://user:pass@localhost:5432/mada_taobao?schema=public',
    } as never);

    expect(service.user).toBeDefined();
    expect(service.order).toBeDefined();
    expect(service.financialLedgerEntry).toBeDefined();
    expect(service.warehousePackage).toBeDefined();
    expect(service.shipment).toBeDefined();
    expect(service.webhookEvent).toBeDefined();
  });

  it('defines all required RBAC roles, currencies, platforms, and payment methods', () => {
    expect(Object.values(RoleType)).toEqual([
      'CUSTOMER',
      'ADMIN',
      'SUPER_ADMIN',
      'SUPPORT',
      'PURCHASING_AGENT',
      'WAREHOUSE_OPERATOR',
      'FINANCE_OPERATOR',
      'LOGISTICS_OPERATOR',
    ]);

    expect(Object.values(CurrencyCode)).toEqual(['CNY', 'MGA', 'USD', 'EUR']);
    expect(Object.values(SourcePlatform)).toEqual([
      'TAOBAO',
      'ALIBABA_1688',
      'TMALL',
      'MANUAL',
    ]);
    expect(Object.values(PaymentMethod)).toEqual([
      'MVOLA',
      'ORANGE_MONEY',
      'AIRTEL_MONEY',
      'BANK_TRANSFER',
      'CASH_COUNTER',
      'CARD',
    ]);
    expect(Object.values(LedgerEntryType)).toEqual(['DEBIT', 'CREDIT']);
    expect(Object.values(LedgerAccountCode)).toContain('ESCROW_LIABILITY');
  });

  it('preserves decimal-safe arithmetic for CNY-to-MGA pricing and balanced double-entry journals', () => {
    // Avoids JS floating point drift (0.1 + 0.2 !== 0.3)
    const sum = new Prisma.Decimal('0.1').plus('0.2');
    expect(sum.toFixed(2)).toBe('0.30');

    // High-precision FX conversion: 128.50 CNY * 635.42500000 MGA/CNY
    const unitPriceCny = new Prisma.Decimal('128.50');
    const quantity = 3;
    const fxRate = new Prisma.Decimal('635.42500000');
    const subtotalCny = unitPriceCny.mul(quantity);
    const subtotalMga = subtotalCny.mul(fxRate).toDecimalPlaces(2);
    const serviceFeeMga = subtotalMga.mul('0.08').toDecimalPlaces(2);
    const totalMga = subtotalMga.plus(serviceFeeMga);

    expect(subtotalCny.toFixed(2)).toBe('385.50');
    expect(subtotalMga.toFixed(2)).toBe('244956.34');
    expect(serviceFeeMga.toFixed(2)).toBe('19596.51');
    expect(totalMga.toFixed(2)).toBe('264552.85');

    // Balanced double-entry journal invariant (SUM(DEBIT) - SUM(CREDIT) == 0)
    const journalLines = [
      {
        accountCode: LedgerAccountCode.PAYMENT_GATEWAY_CLEARING,
        entryType: LedgerEntryType.DEBIT,
        amount: totalMga,
      },
      {
        accountCode: LedgerAccountCode.ESCROW_LIABILITY,
        entryType: LedgerEntryType.CREDIT,
        amount: subtotalMga,
      },
      {
        accountCode: LedgerAccountCode.PLATFORM_FEE_REVENUE,
        entryType: LedgerEntryType.CREDIT,
        amount: serviceFeeMga,
      },
    ];

    const netBalance = journalLines.reduce((acc, line) => {
      return line.entryType === LedgerEntryType.DEBIT
        ? acc.plus(line.amount)
        : acc.minus(line.amount);
    }, new Prisma.Decimal(0));

    expect(netBalance.isZero()).toBe(true);
  });

  it('enforces key unique constraints and referential integrity rules in schema.prisma', () => {
    // Unique constraints for idempotency, authentication, and source deduplication
    expect(schemaSource).toMatch(/model User \{[\s\S]*email\s+String\?\s+@unique/);
    expect(schemaSource).toMatch(/model User \{[\s\S]*phone\s+String\?\s+@unique/);
    expect(schemaSource).toMatch(/model UserRole \{[\s\S]*@@unique\(\[userId, role\]\)/);
    expect(schemaSource).toMatch(/model RefreshToken \{[\s\S]*tokenHash\s+String\s+@unique/);
    expect(schemaSource).toMatch(
      /model ProductSource \{[\s\S]*@@unique\(\[platform, externalProductId\]\)/,
    );
    expect(schemaSource).toMatch(/model Order \{[\s\S]*orderNumber\s+String\s+@unique/);
    expect(schemaSource).toMatch(/model Payment \{[\s\S]*idempotencyKey\s+String\s+@unique/);
    expect(schemaSource).toMatch(
      /model PaymentTransaction \{[\s\S]*idempotencyKey\s+String\s+@unique/,
    );
    expect(schemaSource).toMatch(/model Refund \{[\s\S]*idempotencyKey\s+String\s+@unique/);
    expect(schemaSource).toMatch(
      /model WebhookEvent \{[\s\S]*@@unique\(\[provider, externalEventId\]\)/,
    );

    // Referential integrity: historical financial/order records never cascade delete
    expect(schemaSource).toMatch(
      /model Order \{[\s\S]*user\s+User\s+@relation\("OrderCustomer"[^)]*onDelete:\s*Restrict/,
    );
    expect(schemaSource).toMatch(
      /model OrderItem \{[\s\S]*product\s+Product\?\s+@relation\([^)]*onDelete:\s*SetNull/,
    );
    expect(schemaSource).toMatch(
      /model Payment \{[\s\S]*order\s+Order\s+@relation\([^)]*onDelete:\s*Restrict/,
    );
    expect(schemaSource).toMatch(
      /model FinancialLedgerEntry \{[\s\S]*order\s+Order\?\s+@relation\([^)]*onDelete:\s*Restrict/,
    );
    expect(schemaSource).toMatch(
      /model FinancialLedgerEntry \{[\s\S]*payment\s+Payment\?\s+@relation\([^)]*onDelete:\s*Restrict/,
    );
  });
});
