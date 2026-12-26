// Unified marketplace search: keyword, image upload, image URL and product link.
// Shared by apps/desktop and apps/mobile (same file in both apps).
import type { Ref } from 'vue';

export type SearchLocale = 'fr' | 'mg';
export type SearchChannel = '1688' | 'taobao';
export type SearchMode = 'keyword' | 'image' | 'imageUrl' | 'link';
export type SearchSort = '' | 'PRICE_ASC' | 'PRICE_DESC';

const MODES: SearchMode[] = ['keyword', 'image', 'imageUrl', 'link'];
const MAX_BASE64 = 5_200_000; // ≈ 3.9 MB of image bytes, under the 4 MB server limit
const MAX_SOURCE_FILE = 25 * 1024 * 1024;
const PRODUCT_HOSTS = ['taobao.com', '1688.com', 'tmall.com'];

const text = {
  fr: {
    minKeyword: 'Saisissez au moins 2 caractères.',
    needImage: 'Choisissez une image, ou glissez-la ici.',
    lostImage: 'Aucune image chargée. Choisissez à nouveau une image.',
    badImageUrl: 'Collez l’adresse https d’une image publique (2048 caractères maximum).',
    badLink: 'Collez un lien produit Taobao, Tmall ou 1688.',
    notImage: 'Ce fichier n’est pas une image.',
    tooBig: 'Image trop lourde, même après compression. Essayez une autre image.',
    unreadable: 'Impossible de lire cette image.',
    unavailable: 'Recherche indisponible pour le moment. Réessayez dans un instant.',
    noResults: 'Aucun produit trouvé.',
  },
  mg: {
    minKeyword: 'Manorata teny 2 farafahakeliny.',
    needImage: 'Misafidiana sary, na atsofohy eto.',
    lostImage: 'Tsy misy sary. Misafidiana sary indray.',
    badImageUrl: 'Apetaho ny adiresy https an’ny sary iray (hatramin’ny 2048 litera).',
    badLink: 'Apetaho rohy vokatra Taobao, Tmall na 1688.',
    notImage: 'Tsy sary io rakitra io.',
    tooBig: 'Mavesatra loatra ny sary na dia efa nohamaivanina aza. Andramo sary hafa.',
    unreadable: 'Tsy voavaky ity sary ity.',
    unavailable: 'Tsy mandeha ny fikarohana amin’izao. Andramo indray afaka kelikely.',
    noResults: 'Tsy nahitana vokatra.',
  },
};

function isProductLink(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol.startsWith('http') && PRODUCT_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch { return false; }
}

function isImageUrl(value: string) {
  if (value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && url.hostname.includes('.');
  } catch { return false; }
}

/** Downscale and re-encode in the browser so uploads stay under the server limit. */
async function compressImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('unreadable'));
      element.src = objectUrl;
    });
    for (const maxSide of [1600, 1200, 900]) {
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('unreadable');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.78, 0.66]) {
        const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
        if (base64.length <= MAX_BASE64) return base64;
      }
    }
    throw new Error('too-big');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function useProductSearch(locale: Ref<SearchLocale>) {
  const route = useRoute();
  const router = useRouter();

  const channel = ref<SearchChannel>('1688');
  const mode = ref<SearchMode>('keyword');
  const q = ref('');
  const sort = ref<SearchSort>('');
  const priceMin = ref('');
  const priceMax = ref('');
  const imagePreview = ref('');
  const imageBase64 = ref('');
  const imageName = ref('');
  const imageBusy = ref(false);
  const items = ref<any[] | null>(null);
  const total = ref(0);
  const detail = ref<any | null>(null);
  const busy = ref(false);
  const error = ref('');
  const searched = ref<{ mode: SearchMode; channel: SearchChannel; q: string } | null>(null);

  const t = computed(() => text[locale.value]);
  const hasFilters = computed(() => Boolean(sort.value || priceMin.value || priceMax.value));

  function clearResults() {
    items.value = null;
    total.value = 0;
    detail.value = null;
    error.value = '';
    searched.value = null;
  }

  function clearImage() {
    if (imagePreview.value) URL.revokeObjectURL(imagePreview.value);
    imagePreview.value = '';
    imageBase64.value = '';
    imageName.value = '';
  }

  async function setImageFile(file: File | null | undefined) {
    if (!file) return false;
    error.value = '';
    if (!file.type.startsWith('image/')) { error.value = t.value.notImage; return false; }
    if (file.size > MAX_SOURCE_FILE) { error.value = t.value.tooBig; return false; }
    imageBusy.value = true;
    try {
      const base64 = await compressImage(file);
      clearImage();
      imagePreview.value = URL.createObjectURL(file);
      imageBase64.value = base64;
      imageName.value = file.name;
      mode.value = 'image';
      return true;
    } catch (cause: any) {
      error.value = cause?.message === 'too-big' ? t.value.tooBig : t.value.unreadable;
      return false;
    } finally {
      imageBusy.value = false;
    }
  }

  /** Paste handler: an image on the clipboard switches to image search. */
  async function handlePaste(event: ClipboardEvent) {
    const file = [...(event.clipboardData?.items ?? [])].find((item) => item.type.startsWith('image/'))?.getAsFile();
    if (!file) return false;
    event.preventDefault();
    return setImageFile(file);
  }

  function syncQuery() {
    const query: Record<string, string> = { ...(route.query as Record<string, string>), channel: channel.value, mode: mode.value };
    if (q.value.trim()) query.q = q.value.trim(); else delete query.q;
    const filters = mode.value !== 'link';
    if (filters && sort.value) query.sort = sort.value; else delete query.sort;
    if (filters && priceMin.value) query.min = priceMin.value; else delete query.min;
    if (filters && priceMax.value) query.max = priceMax.value; else delete query.max;
    void router.replace({ query, hash: route.hash });
  }

  function priceFilters() {
    return {
      sort: sort.value || undefined,
      price_start: priceMin.value ? Number(priceMin.value) : undefined,
      price_end: priceMax.value ? Number(priceMax.value) : undefined,
    };
  }

  async function submit() {
    const value = q.value.trim();
    error.value = '';
    if (mode.value === 'keyword' && value.length < 2) { error.value = t.value.minKeyword; return false; }
    if (mode.value === 'image' && !imageBase64.value) { error.value = t.value.needImage; return false; }
    if (mode.value === 'imageUrl' && !isImageUrl(value)) { error.value = t.value.badImageUrl; return false; }
    if (mode.value === 'link' && !isProductLink(value)) { error.value = t.value.badLink; return false; }

    busy.value = true;
    detail.value = null;
    syncQuery();
    try {
      if (mode.value === 'link') {
        const result = await $fetch<any>('/api/products/detail', { method: 'POST', body: { url: value, language: locale.value } });
        detail.value = result?.product ?? result?.data?.product ?? result;
        items.value = null;
        total.value = 0;
      } else {
        const body = mode.value === 'keyword'
          ? { channel: channel.value, keyword: value, page: 1, page_size: 20, language: locale.value, ...priceFilters() }
          : { channel: channel.value, ...(mode.value === 'image' ? { image_base64: imageBase64.value, keyword: value || undefined } : { image_url: value }), page: 1, language: locale.value, ...priceFilters() };
        const result = await $fetch<any>(mode.value === 'keyword' ? '/api/products/search' : '/api/products/search-by-image', { method: 'POST', body });
        const list = result?.items ?? result?.data?.items ?? [];
        items.value = Array.isArray(list) ? list : [];
        total.value = Number(result?.total ?? result?.pagination?.total ?? result?.data?.total ?? result?.data?.pagination?.total) || items.value.length;
        if (!items.value.length) error.value = t.value.noResults;
      }
      searched.value = { mode: mode.value, channel: channel.value, q: value };
      return true;
    } catch (cause: any) {
      items.value = [];
      total.value = 0;
      searched.value = { mode: mode.value, channel: channel.value, q: value };
      error.value = cause?.data?.statusMessage || cause?.statusMessage ? productErrorMessage(cause, locale.value) : t.value.unavailable;
      return false;
    } finally {
      busy.value = false;
    }
  }

  /** Read channel / mode / q / filters from the URL; run the search again when it can be. */
  async function restoreFromQuery() {
    const query = route.query;
    if (query.channel === '1688' || query.channel === 'taobao') channel.value = query.channel;
    if (typeof query.mode === 'string' && MODES.includes(query.mode as SearchMode)) mode.value = query.mode as SearchMode;
    if (typeof query.q === 'string') q.value = query.q.slice(0, 2048);
    if (query.sort === 'PRICE_ASC' || query.sort === 'PRICE_DESC') sort.value = query.sort;
    if (typeof query.min === 'string' && /^\d+(\.\d+)?$/.test(query.min)) priceMin.value = query.min;
    if (typeof query.max === 'string' && /^\d+(\.\d+)?$/.test(query.max)) priceMax.value = query.max;
    if (!query.mode) return false;
    if (mode.value === 'image') { if (!imageBase64.value) error.value = t.value.lostImage; return false; }
    if (!q.value.trim()) return false;
    return submit();
  }

  function setMode(next: SearchMode) {
    if (mode.value === next) return;
    const previous = mode.value;
    mode.value = next;
    error.value = '';
    // A URL typed for one mode makes no sense as a keyword for another.
    if ((previous === 'imageUrl' || previous === 'link' || next === 'imageUrl' || next === 'link') && /^https?:\/\//i.test(q.value.trim())) q.value = '';
  }

  function setChannel(next: SearchChannel) {
    if (channel.value === next) return;
    channel.value = next;
    clearResults();
  }

  async function applyFilters() {
    if (!searched.value || searched.value.mode === 'link') return false;
    return submit();
  }

  onBeforeUnmount(clearImage);

  return {
    channel, mode, q, sort, priceMin, priceMax, imagePreview, imageName, imageBusy, items, total, detail, busy, error, searched, hasFilters,
    setMode, setChannel, setImageFile, clearImage, clearResults, handlePaste, submit, restoreFromQuery, applyFilters,
  };
}
