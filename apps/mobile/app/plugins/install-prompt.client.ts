// Popup "Ajouter à l'écran d'accueil" — mobile uniquement, si l'app n'est pas déjà installée.
const DISMISS_KEY = 'mt-install-dismissed';
const DISMISS_DAYS = 7;
const SHOW_DELAY_MS = 4000;

type DeferredPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export default defineNuxtPlugin(() => {
  const ua = navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobile = isIos || /android|mobile/i.test(ua);
  if (!isMobile) return;

  const isInstalled = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isInstalled()) return;

  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    if (at && Date.now() - at < DISMISS_DAYS * 86400000) return;
  } catch {
    /* localStorage indisponible */
  }

  let deferred: DeferredPrompt | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as DeferredPrompt;
  });

  let shown = false;
  const close = (root: HTMLElement, remember: boolean) => {
    if (remember) {
      try {
        localStorage.setItem(DISMISS_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    }
    root.remove();
  };

  const show = () => {
    if (shown || isInstalled()) return;
    // Android sans prompt natif (Firefox, etc.) : on affiche quand même les étapes manuelles.
    shown = true;

    const root = document.createElement('div');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', "Ajouter MadaTaobao à l'écran d'accueil");
    root.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99999;' +
      'background:#fff;border-radius:18px;box-shadow:0 10px 40px rgba(0,0,0,.25);padding:16px;' +
      'font-family:system-ui,-apple-system,sans-serif;color:#1d2b29;animation:mtUp .3s ease-out';

    const steps = isIos
      ? "Touchez <b>Partager</b> <span style=\"font-size:16px\">⎋</span> en bas de Safari, puis <b>« Sur l'écran d'accueil »</b>."
      : deferred
        ? "Accédez plus vite à la boutique, comme une vraie application."
        : "Ouvrez le menu <b>⋮</b> du navigateur, puis <b>« Ajouter à l'écran d'accueil »</b>.";

    root.innerHTML =
      '<style>@keyframes mtUp{from{transform:translateY(30px);opacity:0}to{transform:none;opacity:1}}</style>' +
      '<div style="display:flex;gap:12px;align-items:center">' +
      '<img src="/icons/icon.svg" alt="" width="48" height="48" style="border-radius:12px;flex:none"/>' +
      '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:16px">Ajouter MadaTaobao à l\'écran d\'accueil</div>' +
      `<div style="font-size:13px;line-height:1.4;margin-top:2px;color:#4a5a57">${steps}</div></div></div>` +
      '<div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end">' +
      '<button data-later style="border:0;background:#eef2f0;color:#1d2b29;border-radius:12px;padding:10px 16px;font-size:14px">Plus tard</button>' +
      (deferred
        ? '<button data-add style="border:0;background:#087f78;color:#fff;border-radius:12px;padding:10px 18px;font-size:14px;font-weight:600">Ajouter</button>'
        : '<button data-ok style="border:0;background:#087f78;color:#fff;border-radius:12px;padding:10px 18px;font-size:14px;font-weight:600">OK, compris</button>') +
      '</div>';

    root.querySelector('[data-later]')?.addEventListener('click', () => close(root, true));
    root.querySelector('[data-ok]')?.addEventListener('click', () => close(root, true));
    root.querySelector('[data-add]')?.addEventListener('click', async () => {
      if (!deferred) return close(root, true);
      await deferred.prompt();
      await deferred.userChoice.catch(() => undefined);
      deferred = null;
      close(root, true);
    });

    document.body.appendChild(root);
  };

  window.addEventListener('appinstalled', () => {
    document.querySelector<HTMLElement>('[aria-label^="Ajouter MadaTaobao"]')?.remove();
  });

  if (document.readyState === 'complete') setTimeout(show, SHOW_DELAY_MS);
  else window.addEventListener('load', () => setTimeout(show, SHOW_DELAY_MS));
});
