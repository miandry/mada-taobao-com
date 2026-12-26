export type Ord = { id: string; orderNumber: string; status: string; paymentStatus: string; paymentReference?: string; paymentMethod?: string; paymentSubmittedAt?: string; paymentRejectReason?: string; hasProof?: boolean; totalMga?: number | string; placedAt?: string; itemCount?: number; items?: { title: string; quantity: number; image?: string | null; platform?: string; sourceUrl?: string; sku?: string | null; externalProductId?: string | null; unitPriceCny?: string; unitPriceMga?: string }[]; history?: { status: string; at: string }[] };

export function useOrderView() {
  const locale = useState<'fr'|'mg'>('mada-locale', () => 'fr');
  const fr = computed(() => locale.value === 'fr');
  const nf = (n: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n);
const STEPS = ['PURCHASING', 'SHIPPED_TO_MG', 'AT_MG_WAREHOUSE', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const stepLabels = computed(() => fr.value
  ? ['Achat produit en Chine', 'Produit en route vers Mada', 'Arrivée du produit', 'Livraison', 'Réception']
  : ['Fividianana any Sina', 'Eny an-dalana', 'Tonga ny entana', 'Fanaterana', 'Fandraisana']);
function badge(o: Ord) {
  if (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT') return fr.value ? 'Paiement refusé' : 'Nolavina ny fandoavana';
  if (o.status === 'PAYMENT_SUBMITTED') return fr.value ? 'En attente de validation' : 'Miandry fankatoavana';
  const i = STEPS.indexOf(o.status);
  if (i >= 0) return stepLabels.value[i];
  if (o.status === 'CANCELLED') return fr.value ? 'Annulée' : 'Foana';
  return fr.value ? 'En attente de paiement' : 'Miandry fandoavana';
}
const cls = (o: Ord) => (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT' ? 'bad' : STEPS.includes(o.status) ? 'ok' : '');
const stepIdx = (o: Ord) => STEPS.indexOf(o.status);
const at = (o: Ord, st: string) => { const h = (o.history || []).filter((x) => x.status === st); return h.length ? h[h.length - 1].at : ''; };
function detail(o: Ord) {
  const idx = stepIdx(o); const paid = o.paymentStatus === 'PAID'; const sub = !!o.paymentSubmittedAt || o.status === 'PAYMENT_SUBMITTED' || paid;
  const rows: { l: string; done: boolean; cur: boolean; at?: string; note?: string }[] = [
    { l: fr.value ? 'Commande passée' : 'Voaray ny kaomandy', done: true, cur: false, at: o.placedAt },
    { l: fr.value ? 'Preuve de paiement envoyée' : 'Alefa ny porofo fandoavana', done: sub, cur: false, at: o.paymentSubmittedAt },
    { l: fr.value ? 'Paiement validé' : 'Voamarina ny fandoavana', done: paid, cur: o.status === 'PAYMENT_SUBMITTED', note: o.status === 'PAYMENT_SUBMITTED' ? (fr.value ? 'En attente de validation' : 'Miandry fankatoavana') : (o.paymentRejectReason && o.status === 'AWAITING_PAYMENT' ? '✕ ' + o.paymentRejectReason : '') },
  ];
  STEPS.forEach((st, i) => rows.push({ l: stepLabels.value[i], done: paid && i < idx || (idx >= 0 && i < idx) || o.status === 'DELIVERED' && i === idx, cur: i === idx && o.status !== 'DELIVERED', at: at(o, st) }));
  return rows;
}
const dt = (v?: string) => (v ? new Date(v).toLocaleDateString(fr.value ? 'fr-FR' : 'fr-FR') : '');

  const itemLink = (i: Ord['items'][number]) => (i.externalProductId ? `/?open=${i.platform === 'ALIBABA_1688' ? '1688' : 'taobao'}:${i.externalProductId}` : '');
  return { locale, fr, nf, STEPS, stepLabels, badge, cls, stepIdx, at, detail, dt, itemLink };
}
