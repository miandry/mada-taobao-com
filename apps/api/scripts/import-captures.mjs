// Imports products captured from client searches into the catalogue (Product + source + images + ZH title).
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../dist/generated/prisma/client.js';

const BATCH = Number(process.env.CAPTURE_BATCH ?? 40);
const MAX_ATTEMPTS = 3;
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const IMG_DIR = process.env.PRODUCT_IMAGE_DIR ?? '/var/lib/mada-taobao/product-images';
const IMG_BASE = process.env.PRODUCT_IMAGE_BASE_URL ?? 'https://mobile.mada-taobao.com/media/products';
const MAX_BYTES = 8 * 1024 * 1024;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };

async function downloadImage(url, dir, name) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'follow' });
  if (!res.ok) throw new Error(`http ${res.status}`);
  const ext = EXT[(res.headers.get('content-type') ?? '').split(';')[0].trim()];
  if (!ext) throw new Error('not an image');
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > MAX_BYTES) throw new Error('bad size');
  await writeFile(path.join(dir, `${name}.${ext}`), buf);
  return `${name}.${ext}`;
}

const log = (m) => console.log(`[captures ${new Date().toISOString()}] ${m}`);

async function importOne(c) {
  const existing = await prisma.productSource.findUnique({
    where: { platform_externalProductId: { platform: c.platform, externalProductId: c.externalProductId } },
    select: { productId: true },
  });
  if (existing) return existing.productId;
  const urls = (Array.isArray(c.imageUrls) ? c.imageUrls : []).filter((u) => typeof u === 'string' && u.startsWith('https://')).slice(0, 8);
  if (!urls.length) throw new Error('no https image');
  const sku = `MT-${c.platform}-${createHash('sha256').update(c.externalProductId).digest('hex').slice(0, 24).toUpperCase()}`;
  const price = c.priceCny;
  const folder = sku.toLowerCase();
  const dir = path.join(IMG_DIR, folder);
  await mkdir(dir, { recursive: true });
  const copies = [];
  for (const [i, u] of urls.entries()) {
    try {
      const file = await downloadImage(u, dir, `${i}-${createHash('sha1').update(u).digest('hex').slice(0, 8)}`);
      copies.push({ sourceUrl: u, storageUrl: `${IMG_BASE}/${folder}/${file}` });
    } catch (e) {
      log(`image skipped ${c.externalProductId}#${i}: ${e.message}`);
    }
  }
  if (!copies.length) throw new Error('no image could be downloaded');
  const product = await prisma.$transaction(async (tx) => {
    const p = await tx.product.create({
      data: {
        sku, sourcePlatform: c.platform, curationStatus: 'IMPORTED_DRAFT', availabilityStatus: 'UNKNOWN',
        basePriceCny: price, isActive: false, sourceLastCheckedAt: new Date(),
      },
    });
    await tx.productSource.create({
      data: {
        productId: p.id, platform: c.platform, externalProductId: c.externalProductId, sourceUrl: c.sourceUrl,
        rawTitleZh: c.title, rawPriceCny: price, rawPayload: { keyword: c.keyword, imageUrls: urls },
        lastSyncedAt: new Date(),
      },
    });
    await tx.productTranslation.create({ data: { productId: p.id, locale: 'ZH', title: c.title.slice(0, 500) } });
    await tx.productImage.createMany({
      data: copies.map((im, i) => ({ productId: p.id, ...im, sortOrder: i, isPrimary: i === 0 })),
    });
    return p;
  });
  return product.id;
}

const rows = await prisma.searchCapture.findMany({
  where: { status: 'PENDING', attempts: { lt: MAX_ATTEMPTS } }, orderBy: { createdAt: 'asc' }, take: BATCH,
});
let ok = 0, ko = 0;
for (const c of rows) {
  await new Promise((r) => setTimeout(r, Number(process.env.CAPTURE_PAUSE_MS ?? 700)));
  try {
    const productId = await importOne(c);
    await prisma.searchCapture.update({ where: { id: c.id }, data: { status: 'DONE', productId, processedAt: new Date(), lastError: null } });
    ok++;
  } catch (e) {
    const attempts = c.attempts + 1;
    await prisma.searchCapture.update({
      where: { id: c.id },
      data: { attempts, lastError: String(e?.message ?? e).slice(0, 500), ...(attempts >= MAX_ATTEMPTS ? { status: 'FAILED', processedAt: new Date() } : {}) },
    });
    ko++;
  }
}
log(`pending=${rows.length} imported=${ok} errors=${ko}`);
await prisma.$disconnect();
