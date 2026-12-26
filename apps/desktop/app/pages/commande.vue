<script setup lang="ts">
type Locale = 'fr' | 'mg';
type Mode = 'SEA' | 'AIR';
type Method = 'MVOLA' | 'ORANGE_MONEY' | 'CARD';
type PaySetting = { method: Method; enabled: boolean; phone?: string; accountName?: string; instructions?: string };
type Estimate = { sea?: any; air?: any; [k: string]: any };

const locale = useState<Locale>('mada-locale', () => 'fr');
const fr = computed(() => locale.value === 'fr');
const cart = useCart();
const auth = useDesktopAuth();
useHead(() => ({ title: fr.value ? 'Commande · MadaTaobao' : 'Kaomandy · MadaTaobao' }));

const { data: rateRes } = await useFetch<{ data?: { effectiveRate?: string } | null }>('/api/exchange-rate', { key: 'exchange-rate' });
const rate = computed(() => Number(rateRes.value?.data?.effectiveRate) || null);
const { data: payRes } = await useFetch<{ data?: PaySetting[] }>('/api/payment-settings', { key: 'pay-settings', headers: { 'x-locale': locale.value } });
const paySettings = computed(() => payRes.value?.data ?? []);

const steps = ['confirm', 'info', 'payment', 'done'] as const;
const step = ref<typeof steps[number]>('confirm');
const stepIdx = computed(() => steps.indexOf(step.value));
const stepLabels = computed(() => fr.value ? ['Confirmation', 'Infos', 'Paiement', 'Terminé'] : ['Fanamarinana', 'Fampahalalana', 'Fandoavana', 'Vita']);
function goStep(i: number) { if (step.value !== 'done' && i <= stepIdx.value) step.value = steps[i]; }

const keys = ref<string[]>([]);
const lines = computed(() => cart.lines.value.filter((l) => keys.value.includes(l.key)));
const subtotalCents = computed(() => lines.value.reduce((t, l) => t + cart.lineTotalCents(l), 0));
const mode = ref<Mode>('SEA');
const est = ref<Estimate | null>(null);
const estLoading = ref(false);
const contactName = ref('');
const contactPhone = ref('');
const method = ref<Method>('MVOLA');
const busy = ref(false);
const error = ref('');
const order = ref<{ id: string; orderNumber: string } | null>(null);
const payRef = ref<{ paymentReference?: string; amount?: any } | null>(null);

const nf = (n: number, d = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(n);
const cny = (c: number) => nf(c / 100, 2);
const mga = (c: number) => (rate.value ? nf(Math.round((c * rate.value) / 100)) : '');
const phoneOk = computed(() => /^(\+261|0)3[2-9]\d{7}$/.test(contactPhone.value.replace(/[\s.-]/g, '')));
const phoneBad = computed(() => contactPhone.value.length > 0 && !phoneOk.value);
const cur = computed(() => (mode.value === 'SEA' ? est.value?.sea : est.value?.air));
const shipAr = computed(() => Number(cur.value?.costMga ?? 0) || 0);
const payInfo = (m: Method) => paySettings.value.find((p) => p.method === m);
const visibleMethods = computed(() => (['MVOLA', 'ORANGE_MONEY', 'CARD'] as Method[]).filter((m) => m === 'CARD' || !paySettings.value.length || payInfo(m)?.enabled !== false));
const totalAr = computed(() => Math.round((subtotalCents.value * (rate.value || 0)) / 100) + shipAr.value);
const copied = ref('');
async function copy(v: string, k: string) { try { await navigator.clipboard.writeText(v); copied.value = k; setTimeout(() => (copied.value = ''), 1500); } catch {} }
const methodHint = (m: Method) => (m === 'CARD' ? (fr.value ? 'Bientôt' : 'Tsy ho ela') : (fr.value ? 'Mobile money' : 'Mobile money'));
const payLogo = (m: Method) => (m === 'MVOLA' ? '/pay/mvola.svg' : m === 'ORANGE_MONEY' ? '/pay/orange.svg' : '/pay/visa.svg');
const methodLabel = (m: Method) => (m === 'MVOLA' ? 'MVola' : m === 'ORANGE_MONEY' ? 'Orange Money' : 'Visa / Carte');

function authHeaders() { return { authorization: `Bearer ${auth.accessToken.value}`, 'x-locale': locale.value }; }

async function loadEstimate() {
  estLoading.value = true;
  try {
    const r = await $fetch<{ data: Estimate }>('/api/shipping/estimate', { method: 'POST', body: { items: lines.value.map((l) => ({ quantity: l.quantity, title: (l as any).title })) } });
    est.value = r.data;
  } catch { est.value = null; } finally { estLoading.value = false; }
}

async function toInfo() {
  error.value = '';
  await auth.restore(locale.value);
  if (!auth.signedIn.value) { sessionStorage.setItem('mada-after-login', '/commande'); sessionStorage.setItem('mada-order-resume', '1'); await navigateTo('/connexion'); return; }
  step.value = 'info';
  if (!contactPhone.value || !contactName.value) {
    try {
      const r = await $fetch<{ phone?: string; name?: string }>('/api/me', { headers: authHeaders() });
      if (!contactPhone.value && r.phone) contactPhone.value = r.phone;
      if (!contactName.value && r.name) contactName.value = r.name;
    } catch { /* ignore */ }
  }
}
function toPayment() {
  if (!phoneOk.value) { error.value = fr.value ? 'Numéro invalide (ex : 034 12 345 67)' : 'Laharana tsy mety (oh: 034 12 345 67)'; return; }
  error.value = ''; step.value = 'payment';
}
const proofRef = ref('');
const proofData = ref('');
const proofName = ref('');
const proofSent = ref(false);
function pickProof(ev: Event) {
  const f = (ev.target as HTMLInputElement).files?.[0];
  if (!f) return;
  proofName.value = f.name;
  const img = new Image();
  const url = URL.createObjectURL(f);
  img.onload = () => {
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let q = 0.8; let d = c.toDataURL('image/jpeg', q);
    while (d.length > 400000 && q > 0.3) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
    proofData.value = d; URL.revokeObjectURL(url);
  };
  img.src = url;
}
async function submitProof() {
  if (!order.value || proofRef.value.trim().length < 3 || !proofData.value) {
    error.value = fr.value ? 'Référence et capture requises.' : 'Ilaina ny tsiahy sy ny sary.'; return;
  }
  busy.value = true; error.value = '';
  try {
    await $fetch(`/api/orders/${order.value.id}/payment-proof`, { method: 'POST', headers: authHeaders(), body: { reference: proofRef.value.trim(), method: methodLabel(method.value), imageBase64: proofData.value } });
    proofSent.value = true;
  } catch (e: any) {
    error.value = e?.data?.message || e?.statusMessage || (fr.value ? 'Erreur, réessayez.' : 'Hadisoana, andramo indray.');
  } finally { busy.value = false; }
}
async function pay() {
  busy.value = true; error.value = '';
  try {
    if (!order.value) {
      const r = await $fetch<{ data: { id: string; orderNumber: string } }>('/api/orders', {
        method: 'POST', headers: authHeaders(),
        body: {
          transportMode: mode.value, contactPhone: contactPhone.value.replace(/[\s.-]/g, ''), contactName: contactName.value || undefined,
          items: lines.value.map((l) => ({ platform: l.platform, externalProductId: l.externalProductId, title: l.title, unitPriceCny: l.unitPriceCny, quantity: l.quantity, image: l.image, sourceUrl: l.sourceUrl, skuLabel: l.skuLabel })),
        },
      });
      order.value = r.data;
    }
    const p = await $fetch<{ data: { paymentReference?: string; amount?: any } }>('/api/payments', { method: 'POST', headers: authHeaders(), body: { orderId: order.value.id, method: method.value } });
    payRef.value = p.data;
    keys.value.forEach((k) => cart.remove(k));
    step.value = 'done';
  } catch (e: any) {
    error.value = e?.data?.message || e?.statusMessage || (fr.value ? 'Erreur, réessayez.' : 'Hadisoana, andramo indray.');
  } finally { busy.value = false; }
}
function setLocale(v: Locale) { locale.value = v; localStorage.setItem('mada-locale', v); document.documentElement.lang = v; }

onMounted(async () => {
  cart.load();
  const saved = localStorage.getItem('mada-locale');
  if (saved === 'fr' || saved === 'mg') setLocale(saved);
  try { keys.value = JSON.parse(sessionStorage.getItem('mada-order-keys') || '[]'); } catch { keys.value = []; }
  if (!lines.value.length) { await navigateTo('/panier'); return; }
  await auth.restore(locale.value);
  if (sessionStorage.getItem('mada-order-resume')) {
    sessionStorage.removeItem('mada-order-resume');
    if (auth.signedIn.value) step.value = 'info';
  }
  loadEstimate();
});
</script>

<template>
  <div class="cart-page">
    <header class="site-header">
      <div class="header-inner page-width">
        <NuxtLink class="brand" to="/" aria-label="MadaTaobao accueil">
          <span class="brand-mark"><span></span><span></span><span></span></span>
          <span class="brand-word">mada<span>taobao</span></span>
        </NuxtLink>
        <div class="header-actions">
          <HeaderAccount :locale="locale" />
          <div class="language-switch" role="group">
            <button type="button" :class="{ active: locale === 'fr' }" @click="setLocale('fr')">FR</button>
            <button type="button" :class="{ active: locale === 'mg' }" @click="setLocale('mg')">MG</button>
          </div>
        </div>
      </div>
    </header>

    <main class="page-width order-main">
      <NuxtLink v-if="step !== 'done'" class="cart-back" to="/panier">← {{ fr ? 'Retour au panier' : 'Hiverina amin’ny harona' }}</NuxtLink>
      <h1>{{ fr ? 'Commande' : 'Kaomandy' }}</h1>
      <ol class="order-steps">
        <li v-for="(label, i) in stepLabels" :key="i" :class="{ active: i === stepIdx, done: i < stepIdx }">
          <button type="button" :disabled="i > stepIdx || step === 'done'" @click="goStep(i)">{{ i < stepIdx ? '✓' : i + 1 }} {{ label }}</button>
        </li>
      </ol>

      <section v-if="step === 'confirm'" class="order-card">
        <h2>{{ fr ? 'Confirmer la commande' : 'Hamarino ny kaomandy' }}</h2>
        <div v-for="l in lines" :key="l.key" class="order-row"><span>{{ l.title.slice(0, 60) }} × {{ l.quantity }}</span><strong>¥{{ cny(cart.lineTotalCents(l)) }}</strong></div>
        <div class="order-row"><span>{{ fr ? 'Produits' : 'Entana' }}</span><strong>¥{{ cny(subtotalCents) }}<template v-if="mga(subtotalCents)"> ≈ {{ mga(subtotalCents) }} Ar</template></strong></div>
        <h2>{{ fr ? 'Transport Chine → Madagascar' : 'Fitaterana Sina → Madagasikara' }}</h2>
        <div class="order-modes">
          <button type="button" class="order-mode" :class="{ active: mode === 'SEA' }" @click="mode = 'SEA'"><strong>🚢 {{ fr ? 'Bateau' : 'Sambo' }}</strong><small>{{ fr ? '2 à 2,5 mois · 2 800 ¥/m³' : '2 ka 2,5 volana · 2 800 ¥/m³' }}</small></button>
          <button type="button" class="order-mode" :class="{ active: mode === 'AIR' }" @click="mode = 'AIR'"><strong>✈️ {{ fr ? 'Avion' : 'Fiaramanidina' }}</strong><small>{{ fr ? '10 à 15 jours · 80 000 Ar/kg' : '10 ka 15 andro · 80 000 Ar/kg' }}</small></button>
        </div>
        <div class="order-row"><span>{{ fr ? 'Transport estimé' : 'Fitaterana tombana' }}</span><strong>{{ estLoading ? '…' : shipAr ? `≈ ${nf(shipAr)} Ar` : (fr ? 'Calculé à la validation' : 'Kajiana rehefa mamarina') }}</strong></div>
        <p class="cart-summary-note">ⓘ {{ fr ? 'Estimation basée sur le poids/volume par défaut de la catégorie. Le prix final est confirmé avant expédition.' : 'Tombana mifototra amin’ny lanja/habe mahazatra. Hamafisina alohan’ny fandefasana ny vidiny farany.' }}</p>
          <p v-if="est?.confidence === 'ESTIMATED'" class="cart-summary-note">⚠️ {{ fr ? 'Transport estimé (marge de sécurité incluse) : un complément pourra être demandé après pesée réelle.' : 'Fandefasana tombanana (misy tahiry fiarovana) : mety hangatahana fanampiny aorian\'ny fandanjalanjana.' }}</p>
        <div class="order-actions"><span></span><button type="button" class="button button-primary" @click="toInfo">{{ fr ? 'Continuer' : 'Tohizana' }}</button></div>
      </section>

      <section v-else-if="step === 'info'" class="order-card">
        <h2>{{ fr ? 'Vos informations' : 'Ny fampahalalanao' }}</h2>
        <label class="order-field">{{ fr ? 'Nom (facultatif)' : 'Anarana (tsy voatery)' }}<input v-model="contactName" type="text" autocomplete="name"></label>
        <label class="order-field">{{ fr ? 'Téléphone (obligatoire)' : 'Laharana finday (voatery)' }}<input v-model="contactPhone" type="tel" placeholder="034 00 000 00" :class="{ invalid: phoneBad }" autocomplete="tel"></label>
        <p v-if="phoneBad || error" class="order-err">{{ fr ? 'Numéro invalide (ex : 034 12 345 67)' : 'Laharana tsy mety (oh: 034 12 345 67)' }}</p>
        <div class="order-actions"><button type="button" class="button" @click="step = 'confirm'">← {{ fr ? 'Retour' : 'Miverina' }}</button><button type="button" class="button button-primary" :disabled="!phoneOk" @click="toPayment">{{ fr ? 'Continuer' : 'Tohizana' }}</button></div>
      </section>

      <section v-else-if="step === 'payment'" class="order-card">
        <h2>{{ fr ? 'Paiement' : 'Fandoavana' }}</h2>
        <div class="pay-recap">
          <div class="order-row"><span>{{ fr ? 'Produits' : 'Entana' }}</span><span>¥{{ cny(subtotalCents) }}<template v-if="mga(subtotalCents)"> · {{ mga(subtotalCents) }} Ar</template></span></div>
          <div class="order-row"><span>{{ fr ? 'Transport' : 'Fitaterana' }} ({{ mode === 'SEA' ? (fr ? 'bateau' : 'sambo') : (fr ? 'avion' : 'fiaramanidina') }})</span><span>{{ nf(shipAr) }} Ar</span></div>
          <div class="order-row total"><span>{{ fr ? 'Total à payer' : 'Totalin’ny haloa' }}</span><strong>{{ rate ? nf(totalAr) + ' Ar' : '¥' + cny(subtotalCents) }}</strong></div>
          <small class="pay-contact">{{ contactName ? contactName + ' · ' : '' }}{{ contactPhone }}</small>
        </div>
        <div class="order-pay">
          <button v-for="m in visibleMethods" :key="m" type="button" class="order-mode" :class="{ active: method === m }" @click="method = m"><img :src="payLogo(m)" alt="" class="pay-logo"><span><strong>{{ methodLabel(m) }}</strong><small>{{ methodHint(m) }}</small></span></button>
        </div>
        <div class="pay-info">
          <strong class="pay-title"><img :src="payLogo(method)" alt="" class="pay-logo">{{ methodLabel(method) }}</strong>
          <template v-if="method !== 'CARD'">
            <div v-if="payInfo(method)?.phone" class="pay-copy"><span>{{ fr ? 'Numéro' : 'Laharana' }} : <b>{{ payInfo(method)?.phone }}</b></span><button type="button" class="button" @click="copy(payInfo(method)?.phone || '', 'phone')">{{ copied === 'phone' ? '✓' : (fr ? 'Copier' : 'Adikao') }}</button></div>
            <span v-if="payInfo(method)?.accountName">{{ fr ? 'Au nom de' : 'Amin’ny anaran’i' }} : <b>{{ payInfo(method)?.accountName }}</b></span>
            <div v-if="rate" class="pay-copy"><span>{{ fr ? 'Montant' : 'Vola' }} : <b>{{ nf(totalAr) }} Ar</b></span><button type="button" class="button" @click="copy(String(totalAr), 'amt')">{{ copied === 'amt' ? '✓' : (fr ? 'Copier' : 'Adikao') }}</button></div>
            <span v-if="payInfo(method)?.instructions">{{ payInfo(method)?.instructions }}</span>
            <span v-if="!payInfo(method)?.phone" class="pay-warn">{{ fr ? 'Numéro bientôt disponible : confirmez la commande, nous vous contacterons.' : 'Haseho tsy ho ela ny laharana : hamarino ny commande, ho antsoinay ianao.' }}</span>
            <ol class="pay-steps">
              <li>{{ fr ? 'Cliquez sur « Confirmer et payer » pour créer la commande.' : 'Tsindrio ny « Hamarina sy handoa » hamoronana ny commande.' }}</li>
              <li>{{ fr ? 'Envoyez le montant au numéro ci-dessus.' : 'Alefaso ny vola amin’ny laharana ambony.' }}</li>
              <li>{{ fr ? 'Utilisez la référence de paiement affichée comme motif.' : 'Ampiasao ho antony ny tsiahy fandoavana aseho.' }}</li>
            </ol>
          </template>
          <span v-else>{{ fr ? 'Le paiement par carte sera disponible prochainement. Confirmez la commande, nous vous enverrons un lien de paiement.' : 'Tsy ho ela ny fandoavana amin’ny karatra. Hamarino ny commande, halefanay ny rohy.' }}</span>
        </div>
        <p v-if="error" class="order-err">{{ error }}</p>
        <div class="order-actions"><button type="button" class="button" @click="step = 'info'">← {{ fr ? 'Retour' : 'Miverina' }}</button><button type="button" class="button button-primary" :disabled="busy" @click="pay">{{ busy ? '…' : (fr ? 'Confirmer et payer' : 'Hamarina sy handoa') }}</button></div>
      </section>

      <section v-else class="order-card order-done">
        <span style="font-size:48px" aria-hidden="true">✅</span>
        <h2>{{ fr ? 'Commande enregistrée' : 'Voarakitra ny kaomandy' }}</h2>
        <p v-if="order">N° <strong>{{ order.orderNumber }}</strong> <button type="button" class="button" @click="copy(order.orderNumber, 'ref')">{{ copied === 'ref' ? (fr ? 'Copié ✓' : 'Voadika ✓') : (fr ? 'Copier' : 'Adikao') }}</button></p>
        <p v-if="order && !proofSent" class="order-err" style="color:var(--amber-text)">{{ fr ? '⚠ Indiquez cette référence dans la « description / motif » de votre paiement.' : '⚠ Soraty ao amin\'ny « description / motif » ny fandoavana ity référence ity.' }}</p>
        <p v-if="payRef?.paymentReference">{{ fr ? 'Référence de paiement' : 'Tsiahy fandoavana' }} : <strong>{{ payRef.paymentReference }}</strong></p>
        <template v-if="!proofSent">
          <p>{{ fr ? 'Effectuez le paiement avec le numéro indiqué, puis cliquez sur « J’ai payé » en joignant la référence et la capture.' : 'Alefaso ny fandoavana, avy eo ampidiro ny tsiahy sy ny sary.' }}</p>
          <div class="proof-form">
            <input v-model="proofRef" class="proof-input" maxlength="80" :placeholder="fr ? 'Référence de la transaction' : 'Tsiahy fandoavana'" />
            <input class="proof-file" type="file" accept="image/*" @change="pickProof" />
            <img v-if="proofData" :src="proofData" class="proof-preview" alt="" />
            <p v-if="error" class="order-err">{{ error }}</p>
            <button type="button" class="button button-primary" :disabled="busy" @click="submitProof">{{ busy ? '…' : (fr ? 'J’ai payé' : 'Efa nandoa aho') }}</button>
          </div>
          <p style="font-size:13px;color:var(--text-secondary)">{{ fr ? 'Commande enregistrée sans paiement : vous pouvez discuter avec nous puis payer plus tard.' : 'Voarakitra ny kaomandy tsy nandoa : afaka mifampiresaka aloha, avy eo mandoa any aoriana.' }}</p>
          <NuxtLink class="button" to="/commandes">{{ fr ? 'Payer plus tard' : 'Handoa tatỳ aoriana' }}</NuxtLink>
        </template>
        <template v-else>
          <p><strong>{{ fr ? 'En attente de validation' : 'Miandry fanamarinana' }}</strong></p>
          <p>{{ fr ? 'Un administrateur vérifie votre paiement.' : 'Mahamarina ny fandoavanao ny mpitantana.' }}</p>
          <NuxtLink class="button" to="/commandes">{{ fr ? 'Suivre ma commande' : 'Araho ny kaomandiko' }}</NuxtLink>
        </template>
        <NuxtLink class="button button-primary" to="/">{{ fr ? 'Retour à l’accueil' : 'Hiverina amin’ny fandraisana' }}</NuxtLink>
      </section>
    </main>
  </div>
</template>
