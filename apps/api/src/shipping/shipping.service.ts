import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service.js';

export type TransportMode = 'SEA' | 'AIR';
export const parseMode = (v: unknown): TransportMode | null => (v === 'SEA' || v === 'AIR' ? v : null);

type Tariff = Awaited<ReturnType<PrismaService['shippingCategoryTariff']['findFirstOrThrow']>>;

const num = (v: unknown, min: number, max: number): number => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new BadRequestException('invalid_field');
  return n;
};

@Injectable()
export class ShippingService {
  constructor(private readonly prisma: PrismaService, private readonly rates: ExchangeRatesService) {}

  list() { return this.prisma.shippingCategoryTariff.findMany({ orderBy: [{ isDefault: 'desc' }, { name: 'asc' }] }).then((r) => r.map((t) => this.ser(t))); }

  private ser(t: Tariff) {
    return {
      id: t.id, code: t.code, name: t.name, seaRateCnyPerM3: t.seaRateCnyPerM3.toString(), airRateMgaPerKg: t.airRateMgaPerKg.toString(),
      defaultWeightKg: t.defaultWeightKg.toString(), defaultVolumeM3: t.defaultVolumeM3.toString(),
      seaDaysMin: t.seaDaysMin, seaDaysMax: t.seaDaysMax, airDaysMin: t.airDaysMin, airDaysMax: t.airDaysMax, isDefault: t.isDefault,
    };
  }

  private fields(body: Record<string, unknown>, partial: boolean) {
    const d: Record<string, unknown> = {};
    const set = (k: string, f: () => unknown) => { if (!partial || body[k] !== undefined) d[k] = f(); };
    set('name', () => { if (typeof body.name !== 'string' || !body.name.trim()) throw new BadRequestException('invalid_field'); return body.name.trim().slice(0, 120); });
    set('seaRateCnyPerM3', () => num(body.seaRateCnyPerM3, 0, 1e7));
    set('airRateMgaPerKg', () => num(body.airRateMgaPerKg, 0, 1e9));
    set('defaultWeightKg', () => num(body.defaultWeightKg, 0, 10000));
    set('defaultVolumeM3', () => num(body.defaultVolumeM3, 0, 1000));
    for (const k of ['seaDaysMin', 'seaDaysMax', 'airDaysMin', 'airDaysMax']) set(k, () => Math.floor(num(body[k], 0, 1000)));
    return d;
  }

  async create(body: Record<string, unknown>) {
    const code = typeof body.code === 'string' ? body.code.trim().toLowerCase() : '';
    if (!/^[a-z0-9_-]{2,60}$/.test(code)) throw new BadRequestException('invalid_field');
    const d = this.fields({ seaRateCnyPerM3: 2800, airRateMgaPerKg: 80000, defaultWeightKg: 0.5, defaultVolumeM3: 0.005, seaDaysMin: 60, seaDaysMax: 75, airDaysMin: 10, airDaysMax: 15, ...body }, false);
    return this.ser(await this.prisma.shippingCategoryTariff.create({ data: { code, ...(d as any) } }));
  }

  async update(id: string, body: Record<string, unknown>) {
    const found = await this.prisma.shippingCategoryTariff.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('not_found');
    return this.ser(await this.prisma.shippingCategoryTariff.update({ where: { id }, data: this.fields(body, true) as any }));
  }

  async remove(id: string) {
    const found = await this.prisma.shippingCategoryTariff.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('not_found');
    if (found.isDefault) throw new BadRequestException('cannot_delete_default');
    await this.prisma.shippingCategoryTariff.delete({ where: { id } });
    return { id };
  }

  /** Estimate both transport modes for items [{quantity, categoryCode?}] using the CNY→MGA rate. */
  async estimate(rawItems: unknown) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) throw new BadRequestException('invalid_items');
    const tariffs = await this.prisma.shippingCategoryTariff.findMany();
    const fallback = tariffs.find((t) => t.isDefault);
    if (!fallback) throw new NotFoundException('shipping_tariff_missing');
    const rate = await this.rates.current();
    const cnyToMga = rate ? new Prisma.Decimal(rate.effectiveRate) : null;

    let weight = new Prisma.Decimal(0), seaCny = new Prisma.Decimal(0), airMga = new Prisma.Decimal(0), volume = new Prisma.Decimal(0);
    const d = { sMin: fallback.seaDaysMin, sMax: fallback.seaDaysMax, aMin: fallback.airDaysMin, aMax: fallback.airDaysMax };
    let fromProduct = 0, usedDefaults = 0;
    for (const e of rawItems) {
      const o = (e ?? {}) as Record<string, unknown>;
      const q = Math.min(999, Math.max(1, Math.floor(Number(o.quantity)) || 1));
      const code = typeof o.categoryCode === 'string' ? o.categoryCode : '';
      const t = tariffs.find((x) => x.code === code) ?? fallback;
      const pw = Number(o.weightKg), pv = Number(o.volumeM3);
      // Plausible per-piece ranges: anything beyond is a unit/parse error from the provider (e.g. carton dims, mm vs cm).
      let okW = Number.isFinite(pw) && pw > 0 && pw <= 60, okV = Number.isFinite(pv) && pv > 0 && pv <= 0.3;
      // Cross-check: density outside 5–2000 kg/m³ means one of the two values is wrong → distrust both.
      if (okW && okV) { const dens = pw / pv; if (dens < 5 || dens > 2000) { okW = false; okV = false; } }
      let wd: Prisma.Decimal, vd: Prisma.Decimal;
      if (okW && okV) { wd = new Prisma.Decimal(pw); vd = new Prisma.Decimal(pv); }
      else if (okW) { wd = new Prisma.Decimal(pw); vd = Prisma.Decimal.min(t.defaultVolumeM3, new Prisma.Decimal(pw).div(150)); } // volume derived from weight (density ~150 kg/m³)
      else if (okV) { vd = new Prisma.Decimal(pv); wd = Prisma.Decimal.min(t.defaultWeightKg, new Prisma.Decimal(pv).mul(150)); }
      else { wd = t.defaultWeightKg; vd = t.defaultVolumeM3; }
      const w = wd.mul(q), v = vd.mul(q);
      if (okW && okV) fromProduct += 1; else usedDefaults += 1;
      weight = weight.add(w); volume = volume.add(v);
      seaCny = seaCny.add(v.mul(t.seaRateCnyPerM3));
      airMga = airMga.add(w.mul(t.airRateMgaPerKg));
      d.sMin = Math.max(d.sMin, t.seaDaysMin); d.sMax = Math.max(d.sMax, t.seaDaysMax);
      d.aMin = Math.max(d.aMin, t.airDaysMin); d.aMax = Math.max(d.aMax, t.airDaysMax);
    }
    return {
      fromProduct, usedDefaults,
      weightKg: weight.toDecimalPlaces(3).toString(), volumeM3: volume.toDecimalPlaces(4).toString(), exchangeRate: cnyToMga?.toString() ?? null,
      sea: { mode: 'SEA', costCny: seaCny.toDecimalPlaces(2).toString(), costMga: cnyToMga ? seaCny.mul(cnyToMga).toDecimalPlaces(0).toString() : null, daysMin: d.sMin, daysMax: d.sMax },
      air: { mode: 'AIR', costMga: airMga.toDecimalPlaces(0).toString(), daysMin: d.aMin, daysMax: d.aMax },
    };
  }
}
