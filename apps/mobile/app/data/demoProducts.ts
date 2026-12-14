export type DemoProduct = {
  id: string;
  title: string;
  titleMg: string;
  category: string;
  categoryMg: string;
  sourcePlatform: string;
  priceCny: string;
  priceMGAExample: string;
  icon: string;
  color: string;
  swatches: string[];
  sizes: string[];
  rating: string;
  reviews: number;
  sold: number;
  description: string;
  descriptionMg: string;
  variants: string[];
};

// Local showcase data only. These are fictional examples, not supplier listings or live prices.
export const demoProducts: DemoProduct[] = [
  {
    id: 'demo-sneakers', title: 'Baskets tendance unisexes', titleMg: 'Kiraro fanatanjahantena uniseks',
    category: 'Mode & accessoires', categoryMg: 'Akanjo sy kojakoja', sourcePlatform: '1688',
    priceCny: '89,00', priceMGAExample: '99 100', icon: '👟', color: 'mint',
    swatches: ['#16835d', '#293039', '#e8e8e2', '#c8aa87'], sizes: ['39', '40', '41', '42', '43'],
    rating: '4,7', reviews: 128, sold: 532,
    description: 'Exemple fictif de fiche produit pour illustrer le choix des variantes et le parcours de devis.',
    descriptionMg: 'Ohatra noforonina hanehoana ny fisafidianana karazany sy ny fangatahana tombam-bidy.',
    variants: ['Vert / Blanc', 'Noir', 'Blanc', 'Beige'],
  },
  {
    id: 'demo-bag', title: 'Sac bandoulière minimaliste', titleMg: 'Kitapo soroka tsotra',
    category: 'Mode & accessoires', categoryMg: 'Akanjo sy kojakoja', sourcePlatform: 'TAOBAO',
    priceCny: '56,00', priceMGAExample: '72 400', icon: '👜', color: 'peach',
    swatches: ['#a55e37', '#292c35', '#ded8cc'], sizes: ['Unique'],
    rating: '4,8', reviews: 86, sold: 214,
    description: 'Article de démonstration. Les options et le prix final doivent être confirmés auprès du fournisseur.',
    descriptionMg: 'Entana andrana. Hamafisina amin’ny mpamatsy ny safidy sy ny vidiny farany.',
    variants: ['Cognac', 'Noir', 'Sable'],
  },
  {
    id: 'demo-lamp', title: 'Lampe de bureau orientable', titleMg: 'Jiro birao azo ahodina',
    category: 'Maison & déco', categoryMg: 'Trano sy haingon-trano', sourcePlatform: '1688',
    priceCny: '42,00', priceMGAExample: '64 800', icon: '💡', color: 'butter',
    swatches: ['#d8b541', '#ece9df', '#536b65'], sizes: ['Unique'],
    rating: '4,6', reviews: 54, sold: 173,
    description: 'Exemple fictif pour présenter la recherche et la demande de prix dans l’application.',
    descriptionMg: 'Ohatra noforonina hanehoana ny fikarohana sy ny fangatahana vidiny ao amin’ny rindranasa.',
    variants: ['Jaune', 'Crème', 'Vert'],
  },
  {
    id: 'demo-headphones', title: 'Écouteurs sans fil', titleMg: 'Écouteur tsy misy tariby',
    category: 'High-Tech & mobile', categoryMg: 'Teknolojia sy finday', sourcePlatform: 'TAOBAO',
    priceCny: '79,00', priceMGAExample: '88 500', icon: '🎧', color: 'lavender',
    swatches: ['#25292c', '#e9e9e6', '#c8c3eb'], sizes: ['Unique'],
    rating: '4,5', reviews: 93, sold: 309,
    description: 'Fiche de démonstration. Aucun achat ni aucune disponibilité fournisseur ne sont garantis.',
    descriptionMg: 'Pejy andrana. Tsy antoka ny fisian’ny entana na ny fividianana amin’ny mpamatsy.',
    variants: ['Noir', 'Blanc', 'Lavande'],
  },
];

export const demoOrder = {
  number: 'MT-DEMO-25031876',
  date: '18 mars · 10:24',
  product: demoProducts[0]!,
  events: [
    { fr: 'Commande confirmée', mg: 'Voamarina ny kaomandy', date: '18 mars · 10:24', done: true },
    { fr: 'Achat auprès du fournisseur', mg: 'Novidina tamin’ny mpamatsy', date: '19 mars · 08:42', done: true },
    { fr: 'Reçu à l’entrepôt en Chine', mg: 'Tonga tao amin’ny trano fanatobiana', date: '21 mars · 09:12', done: true },
    { fr: 'Expédié vers Madagascar', mg: 'Nalefa ho aty Madagasikara', date: '22 mars · 11:30', done: false },
    { fr: 'Arrivé à Madagascar', mg: 'Tonga eto Madagasikara', date: 'Estimation · 27–29 mars', done: false },
    { fr: 'Livré', mg: 'Voaray', date: 'Estimation · 29–31 mars', done: false },
  ],
};
