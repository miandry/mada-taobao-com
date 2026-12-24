// Cart kept in this browser (localStorage), without an account.
// Prices are indicative: the server must re-check every price before an order is placed.
// Each app (mobile, desktop) runs on its own address, so each keeps its own cart.
export type CartPlatform = '1688' | 'taobao';
export type CartLine = {
  key: string;
  platform: CartPlatform;
  externalProductId: string;
  skuId?: string;
  skuLabel?: string;
  title: string;
  image?: string;
  unitPriceCny: string; // decimal string, e.g. "7.60"
  quantity: number;
  minOrder?: number;
  sourceUrl?: string;
  weightKg?: number; // per piece, from the product detail
  volumeM3?: number; // per piece
  addedAt: number;
};
export type CartInput = Omit<CartLine, 'key' | 'addedAt' | 'unitPriceCny' | 'quantity'> & { unitPriceCny: string | number; quantity: number };

const STORAGE_KEY = 'mada-cart-v1';
const MAX_LINES = 50;
const MAX_QUANTITY = 999;
const MAX_STORED = 200_000;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** "7.6", "7,60" or 7.6 → 760 (fen). Returns null for anything that is not a positive amount with at most 2 decimals. */
export function toCents(value: unknown): number | null {
  const raw = typeof value === 'number' ? (Number.isFinite(value) ? value.toFixed(2) : '') : String(value ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  const match = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents > 0 ? cents : null;
}

export const centsToString = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;

function safeUrl(value: unknown) {
  const raw = text(value, 2048);
  if (!raw) return undefined;
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw; // local image proxy
  try { return new URL(raw).protocol === 'https:' ? raw : undefined; } catch { return undefined; }
}

function clampQuantity(value: unknown, min = 1) {
  const number = Math.trunc(Number(value));
  return Math.min(MAX_QUANTITY, Math.max(min, Number.isFinite(number) ? number : min));
}

const pos = (v: unknown, max: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= max ? n : undefined; };

function normalize(raw: any): CartLine | null {
  if (!raw || typeof raw !== 'object') return null;
  const platform: CartPlatform | null = raw.platform === '1688' ? '1688' : raw.platform === 'taobao' ? 'taobao' : null;
  const externalProductId = text(raw.externalProductId, 160);
  const title = text(raw.title, 300);
  const cents = toCents(raw.unitPriceCny);
  if (!platform || !/^[A-Za-z0-9_-]+$/.test(externalProductId) || !title || cents === null) return null;
  const skuId = text(raw.skuId, 160) || undefined;
  const minOrder = raw.minOrder === undefined ? undefined : Math.min(MAX_QUANTITY, clampQuantity(raw.minOrder));
  return {
    key: `${platform}:${externalProductId}:${skuId ?? ''}`,
    platform, externalProductId, skuId,
    skuLabel: text(raw.skuLabel, 200) || undefined,
    title,
    image: safeUrl(raw.image),
    unitPriceCny: centsToString(cents),
    quantity: clampQuantity(raw.quantity, minOrder ?? 1),
    minOrder,
    sourceUrl: safeUrl(raw.sourceUrl),
    weightKg: pos(raw.weightKg, 60), volumeM3: pos(raw.volumeM3, 0.3),
    addedAt: Number.isFinite(Number(raw.addedAt)) ? Number(raw.addedAt) : Date.now(),
  };
}

export function useCart() {
  const lines = useState<CartLine[]>('mada-cart-lines', () => []);
  const ready = useState('mada-cart-ready', () => false);

  function save() {
    if (!import.meta.client) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lines.value)); } catch { /* storage full or blocked: keep the cart in memory */ }
  }

  function read() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY) || '[]';
      const parsed = stored.length > MAX_STORED ? [] : JSON.parse(stored);
      const seen = new Set<string>();
      lines.value = (Array.isArray(parsed) ? parsed : []).map(normalize)
        .filter((line): line is CartLine => Boolean(line) && !seen.has(line!.key) && Boolean(seen.add(line!.key))).slice(0, MAX_LINES);
    } catch {
      lines.value = [];
      localStorage.removeItem(STORAGE_KEY); // corrupted value: start again with an empty cart
    }
  }

  function load() {
    if (!import.meta.client || ready.value) return;
    ready.value = true;
    read();
    window.addEventListener('storage', (event) => { if (event.key === STORAGE_KEY) read(); });
  }

  /** Adds a line or increases the quantity of the same product and SKU. Returns false when the cart is full or the item is invalid. */
  function add(input: CartInput) {
    load();
    const line = normalize({ ...input, addedAt: Date.now() });
    if (!line) return false;
    const existing = lines.value.find((entry) => entry.key === line.key);
    if (existing) {
      existing.quantity = clampQuantity(existing.quantity + line.quantity, existing.minOrder ?? 1);
      existing.unitPriceCny = line.unitPriceCny;
      existing.weightKg = line.weightKg; existing.volumeM3 = line.volumeM3;
    } else {
      if (lines.value.length >= MAX_LINES) return false;
      lines.value = [line, ...lines.value];
    }
    save();
    return true;
  }

  function setQuantity(key: string, quantity: number) {
    const line = lines.value.find((entry) => entry.key === key);
    if (!line) return;
    line.quantity = clampQuantity(quantity, line.minOrder ?? 1);
    save();
  }

  function remove(key: string) {
    lines.value = lines.value.filter((entry) => entry.key !== key);
    save();
  }

  function clear() {
    lines.value = [];
    save();
  }

  const lineTotalCents = (line: CartLine) => (toCents(line.unitPriceCny) ?? 0) * line.quantity;
  const count = computed(() => lines.value.reduce((total, line) => total + line.quantity, 0));
  const subtotalCents = computed(() => lines.value.reduce((total, line) => total + lineTotalCents(line), 0));

  return { lines, count, subtotalCents, lineTotalCents, load, add, setQuantity, remove, clear, maxQuantity: MAX_QUANTITY, maxLines: MAX_LINES };
}
