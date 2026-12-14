import { negotiateAcceptLanguage, normalizeLocale, translate } from './i18n.js';

describe('bilingual locale handling', () => {
  it('supports only French and Malagasy and falls back safely', () => {
    expect(normalizeLocale('MG-mg')).toBe('mg');
    expect(normalizeLocale('zh-CN')).toBeUndefined();
    expect(negotiateAcceptLanguage('en-US;q=0.9, mg;q=0.8, fr;q=0.7')).toBe('mg');
    expect(translate('mg', 'invalidCredentials')).not.toBe(translate('fr', 'invalidCredentials'));
  });

  it('provides matching entries in the French and Malagasy auth catalogs', async () => {
    const fr = await import('./fr/auth.json', { with: { type: 'json' } });
    const mg = await import('./mg/auth.json', { with: { type: 'json' } });
    expect(Object.keys(fr.default).sort()).toEqual(Object.keys(mg.default).sort());
  });

  it('provides matching product catalog entries in both locales', async () => {
    const fr = await import('./fr/products.json', { with: { type: 'json' } });
    const mg = await import('./mg/products.json', { with: { type: 'json' } });
    expect(Object.keys(fr.default).sort()).toEqual(Object.keys(mg.default).sort());
  });
});
