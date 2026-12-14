import frCommon from './fr/common.json' with { type: 'json' };
import mgCommon from './mg/common.json' with { type: 'json' };
import frAuth from './fr/auth.json' with { type: 'json' };
import mgAuth from './mg/auth.json' with { type: 'json' };
import frProducts from './fr/products.json' with { type: 'json' };
import mgProducts from './mg/products.json' with { type: 'json' };

export type Locale = 'fr' | 'mg';
export type MessageKey = keyof typeof frCommon | keyof typeof frAuth | keyof typeof frProducts;
const catalogs = { fr: { ...frCommon, ...frAuth, ...frProducts }, mg: { ...mgCommon, ...mgAuth, ...mgProducts } };

export function normalizeLocale(value?: string | null): Locale | undefined {
  if (!value) return undefined;
  const locale = value.trim().toLowerCase().split(/[-_,;]/)[0];
  return locale === 'fr' || locale === 'mg' ? locale : undefined;
}

export function negotiateAcceptLanguage(value?: string): Locale | undefined {
  if (!value) return undefined;
  return value.split(',').map((part) => ({
    locale: normalizeLocale(part.split(';')[0]),
    quality: Number(part.match(/q=([0-9.]+)/)?.[1] ?? 1),
  })).filter((item) => item.locale && item.quality > 0)
    .sort((a, b) => b.quality - a.quality)[0]?.locale;
}

export function translate(locale: Locale, key: MessageKey): string {
  return catalogs[locale][key] ?? catalogs.fr[key];
}

export function isLocale(value: unknown): value is Locale {
  return value === 'fr' || value === 'mg';
}
