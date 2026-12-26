// Server routes under /api/products answer with a stable code in statusMessage; this turns it into FR/MG text.
// MG strings marked "MG: à relire" are new and should be checked by a native speaker.
type Locale = 'fr' | 'mg';

const MESSAGES: Record<string, { fr: string; mg: string }> = {
  RATE_LIMITED: { fr: 'Trop de recherches, réessayez dans une minute.', mg: 'Be loatra ny fikarohana, andramo indray afaka iray minitra.' }, // MG: à relire
  KEYWORD_LENGTH: { fr: 'Saisissez entre 2 et 120 caractères.', mg: 'Manorata litera 2 ka hatramin’ny 120.' }, // MG: à relire
  CHANNEL_INVALID: { fr: 'Choisissez 1688 ou Taobao.', mg: 'Misafidiana 1688 na Taobao.' }, // MG: à relire
  IMAGE_TOO_LARGE: { fr: 'Choisissez une image de moins de 4 Mo.', mg: 'Misafidiana sary latsaky ny 4 Mo.' }, // MG: à relire
  IMAGE_INVALID: { fr: 'Cette image n’est pas valide. Choisissez une image de moins de 4 Mo.', mg: 'Tsy mety io sary io. Misafidiana sary latsaky ny 4 Mo.' }, // MG: à relire
  IMAGE_URL_INVALID: { fr: 'Collez l’adresse publique d’une image (https://…).', mg: 'Apetaho ny adiresy ampahibemaso an’ny sary (https://…).' }, // MG: à relire
  IMAGE_REQUIRED: { fr: 'Choisissez une image ou collez l’adresse d’une image.', mg: 'Misafidiana sary na apetaho ny adiresin’ny sary.' }, // MG: à relire
  IMAGE_NOT_USABLE: { fr: 'Cette image ne peut pas être utilisée. Essayez-en une autre.', mg: 'Tsy azo ampiasaina io sary io. Andramo sary hafa.' }, // MG: à relire
  LINK_INVALID: { fr: 'Collez un lien produit Taobao ou 1688 valide.', mg: 'Apetaho rohy vokatra Taobao na 1688 marina.' }, // MG: à relire
  LINK_UNSUPPORTED: { fr: 'Seuls les liens Taobao, Tmall et 1688 sont acceptés.', mg: 'Rohy Taobao, Tmall ary 1688 ihany no ekena.' }, // MG: à relire
  PRODUCT_ID_INVALID: { fr: 'Ce produit est introuvable.', mg: 'Tsy hita io vokatra io.' }, // MG: à relire
  SHOP_CHANNEL_UNSUPPORTED: { fr: 'Les boutiques ne sont disponibles que pour les vendeurs 1688.', mg: 'Ho an’ny mpivarotra 1688 ihany ny fivarotana.' }, // MG: à relire
  SELLER_ID_INVALID: { fr: 'Ce vendeur est introuvable.', mg: 'Tsy hita io mpivarotra io.' }, // MG: à relire
  SEARCH_NOT_CONFIGURED: { fr: 'La recherche n’est pas encore disponible. Réessayez plus tard.', mg: 'Tsy mbola azo atao ny fikarohana. Andramo indray any aoriana.' }, // MG: à relire
  UPSTREAM_REJECTED: { fr: 'La recherche n’est pas disponible pour ce site pour le moment.', mg: 'Tsy azo atao aloha ny fikarohana amin’io tranokala io.' }, // MG: à relire
  UPSTREAM_UNAVAILABLE: { fr: 'Le service est momentanément indisponible. Réessayez dans un instant.', mg: 'Tsy azo ampiasaina vetivety ny tolotra. Andramo indray afaka kelikely.' }, // MG: à relire
};

const FALLBACK = { fr: 'Une erreur est survenue. Réessayez dans un instant.', mg: 'Nisy olana. Andramo indray afaka kelikely.' };

export function productErrorMessage(cause: any, locale: Locale): string {
  const code = String(cause?.data?.statusMessage || cause?.statusMessage || '');
  return (MESSAGES[code] ?? FALLBACK)[locale];
}
