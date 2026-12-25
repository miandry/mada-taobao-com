import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ShippingAiService } from './shipping-ai.service.js';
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
  constructor(private readonly prisma: PrismaService, private readonly rates: ExchangeRatesService, private readonly ai: ShippingAiService) {}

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
  async getSettings() {
    return this.prisma.shippingSetting.upsert({ where: { id: 'default' }, update: {}, create: { id: 'default' } });
  }

  serSettings(r: Awaited<ReturnType<ShippingService['getSettings']>>) {
    return {
      marginMeasuredPct: r.marginMeasuredPct.toString(), marginEstimatedPct: r.marginEstimatedPct.toString(),
      volumetricKgPerM3: r.volumetricKgPerM3.toString(), minShippingMgaPerItem: r.minShippingMgaPerItem.toString(),
      minShippingMgaPerOrder: r.minShippingMgaPerOrder.toString(),
    };
  }

  async updateSettings(body: Record<string, unknown>) {
    const b = body ?? {};
    const data: Record<string, number> = {};
    if (b.marginMeasuredPct !== undefined) data.marginMeasuredPct = num(b.marginMeasuredPct, 0, 300);
    if (b.marginEstimatedPct !== undefined) data.marginEstimatedPct = num(b.marginEstimatedPct, 0, 300);
    if (b.volumetricKgPerM3 !== undefined) data.volumetricKgPerM3 = num(b.volumetricKgPerM3, 0, 1000);
    if (b.minShippingMgaPerItem !== undefined) data.minShippingMgaPerItem = num(b.minShippingMgaPerItem, 0, 10_000_000);
    if (b.minShippingMgaPerOrder !== undefined) data.minShippingMgaPerOrder = num(b.minShippingMgaPerOrder, 0, 100_000_000);
    await this.getSettings();
    return this.prisma.shippingSetting.update({ where: { id: 'default' }, data });
  }

  /** Compare estimated vs real shipping cost per category and mode. */
  async calibration() {
    const rows = await this.prisma.order.findMany({
      where: { shippingRealMga: { not: null }, shippingRawMga: { not: null } },
      select: { shippingCategoryCode: true, transportMode: true, shippingRawMga: true, shippingRealMga: true, estimatedShippingMga: true },
    });
    const g = new Map<string, { category: string; mode: string; count: number; estimated: number; raw: number; real: number }>();
    for (const r of rows) {
      const category = r.shippingCategoryCode ?? '—';
      const mode = String(r.transportMode ?? '—');
      const k = category + '|' + mode;
      const e = g.get(k) ?? { category, mode, count: 0, estimated: 0, raw: 0, real: 0 };
      e.count++; e.estimated += Number(r.estimatedShippingMga ?? 0); e.raw += Number(r.shippingRawMga ?? 0); e.real += Number(r.shippingRealMga ?? 0);
      g.set(k, e);
    }
    return [...g.values()].map((e) => ({
      ...e,
      ratioRealOverEstimated: e.estimated > 0 ? +(e.real / e.estimated).toFixed(3) : null,
      suggestedMarginPct: e.raw > 0 ? +(((e.real / e.raw) - 1) * 100).toFixed(1) : null,
      reliable: e.count >= 5,
    })).sort((a, b) => b.count - a.count);
  }

  async estimate(rawItems: unknown) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) throw new BadRequestException('invalid_items');
    const tariffs = await this.prisma.shippingCategoryTariff.findMany();
    const fallback = tariffs.find((t) => t.isDefault);
    if (!fallback) throw new NotFoundException('shipping_tariff_missing');
    const st = await this.getSettings();
    const rate = await this.rates.current();
    const cnyToMga = rate ? new Prisma.Decimal(rate.effectiveRate) : null;
    const D = (n: number | string | Prisma.Decimal) => new Prisma.Decimal(n);
    const mM = D(1).add(st.marginMeasuredPct.div(100)), mE = D(1).add(st.marginEstimatedPct.div(100));
    const volKg = st.volumetricKgPerM3;

    let weight = D(0), volume = D(0);
    let rawSeaCny = D(0), rawAirMga = D(0), seaCny = D(0), airMga = D(0);
    let seaMgaAcc = D(0);
    const d = { sMin: fallback.seaDaysMin, sMax: fallback.seaDaysMax, aMin: fallback.airDaysMin, aMax: fallback.airDaysMax };
    let fromProduct = 0, usedDefaults = 0, aiFilled = 0;
    for (const e of rawItems) {
      const o = (e ?? {}) as Record<string, unknown>;
      const q = Math.min(999, Math.max(1, Math.floor(Number(o.quantity)) || 1));
      const code = typeof o.categoryCode === 'string' ? o.categoryCode : '';
      const t = tariffs.find((x) => x.code === code) ?? fallback;
      let pw = Number(o.weightKg), pv = Number(o.volumeM3);
      const hasMeasured = Number.isFinite(pw) && pw > 0 && pw <= 60 && Number.isFinite(pv) && pv > 0 && pv <= 0.3 && pw / pv >= 5 && pw / pv <= 2000;
      let aiUsed = false;
      if (!hasMeasured) {
        const a = await this.ai.lookup(o.title, code);
        if (a) { pw = a.weightKg; pv = a.volumeM3; aiUsed = true; }
      }
      let okW = Number.isFinite(pw) && pw > 0 && pw <= 60, okV = Number.isFinite(pv) && pv > 0 && pv <= 0.3;
      if (okW && okV) { const dens = pw / pv; if (dens < 5 || dens > 2000) { okW = false; okV = false; } }
      let wd: Prisma.Decimal, vd: Prisma.Decimal;
      if (okW && okV) { wd = D(pw); vd = D(pv); }
      else if (okW) { wd = D(pw); vd = Prisma.Decimal.min(t.defaultVolumeM3, D(pw).div(150)); }
      else if (okV) { vd = D(pv); wd = Prisma.Decimal.min(t.defaultWeightKg, D(pv).mul(150)); }
      else { wd = t.defaultWeightKg; vd = t.defaultVolumeM3; }
      const w = wd.mul(q), v = vd.mul(q);
      const measured = okW && okV;
      if (measured && !aiUsed) fromProduct += 1; else if (aiUsed) aiFilled += 1; else usedDefaults += 1;
      const m = measured && !aiUsed ? mM : mE;
      // Air is billed on the greater of real and volumetric weight.
      const chargeW = Prisma.Decimal.max(w, v.mul(volKg));
      const itemSea = v.mul(t.seaRateCnyPerM3);
      const itemAir = chargeW.mul(t.airRateMgaPerKg);
      weight = weight.add(w); volume = volume.add(v);
      rawSeaCny = rawSeaCny.add(itemSea); rawAirMga = rawAirMga.add(w.mul(t.airRateMgaPerKg));
      seaCny = seaCny.add(itemSea.mul(m));
      const minItem = st.minShippingMgaPerItem.mul(q);
      airMga = airMga.add(Prisma.Decimal.max(itemAir.mul(m), minItem));
      if (cnyToMga) seaMgaAcc = seaMgaAcc.add(Prisma.Decimal.max(itemSea.mul(m).mul(cnyToMga), minItem));
      d.sMin = Math.max(d.sMin, t.seaDaysMin); d.sMax = Math.max(d.sMax, t.seaDaysMax);
      d.aMin = Math.max(d.aMin, t.airDaysMin); d.aMax = Math.max(d.aMax, t.airDaysMax);
    }
    const minOrder = st.minShippingMgaPerOrder;
    const airFinal = Prisma.Decimal.max(airMga, minOrder);
    const seaFinalMga = cnyToMga ? Prisma.Decimal.max(seaMgaAcc, minOrder) : null;
    const confidence = usedDefaults > 0 || aiFilled > 0 ? 'ESTIMATED' : 'MEASURED';
    return {
      fromProduct, usedDefaults, aiFilled, confidence, needsReview: usedDefaults > 0,
      marginPct: { measured: st.marginMeasuredPct.toString(), estimated: st.marginEstimatedPct.toString() },
      weightKg: weight.toDecimalPlaces(3).toString(), volumeM3: volume.toDecimalPlaces(4).toString(), exchangeRate: cnyToMga?.toString() ?? null,
      sea: {
        mode: 'SEA', costCny: seaCny.toDecimalPlaces(2).toString(), costMga: seaFinalMga ? seaFinalMga.toDecimalPlaces(0).toString() : null,
        rawMga: cnyToMga ? rawSeaCny.mul(cnyToMga).toDecimalPlaces(0).toString() : null, daysMin: d.sMin, daysMax: d.sMax,
      },
      air: { mode: 'AIR', costMga: airFinal.toDecimalPlaces(0).toString(), rawMga: rawAirMga.toDecimalPlaces(0).toString(), daysMin: d.aMin, daysMax: d.aMax },
    };
  }
}
