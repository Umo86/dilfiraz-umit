// Turkish / English / French translations and the language switcher.
// Mark text with data-i18n="key" (or data-i18n-placeholder="key").
// The visitor's choice is remembered; otherwise their browser language is used.

const I18N = {
  tr: {
    _name: 'Türkçe', _html: 'tr',
    title: 'Dilfiraz & Umit · 06.12.2026',
    engaged: 'Nişanlandık',
    scroll: 'Kaydır',
    navPro: 'Profesyonel',
    navFamily: 'Aile',
    navShare: 'Paylaşın',
    proTitle: 'Profesyonel Fotoğraflar',
    proSub: '6 Aralık 2026',
    proEmpty: 'Profesyonel fotoğraflar çok yakında burada.',
    famTitle: 'Aile Fotoğrafları',
    famSub: 'Ailemiz ve dostlarımızın objektifinden',
    famEmpty: 'İlk fotoğrafı siz paylaşın.',
    ctaKicker: 'Siz de oradaydınız mı?',
    ctaTitle: 'Fotoğraf ve videolarınızı paylaşın',
    ctaSub: 'Aile Fotoğrafları bölümümüze ekleyin',
    ctaBtn: 'Yükle',
    thanks: 'Bizimle kutladığınız için teşekkürler',
    close: 'Kapat',
    download: 'İndir',
    // Upload page
    upTitle: 'Fotoğraflarınızı paylaşın',
    upBack: '← Galeriye dön',
    upIntro: 'Nişanımızda fotoğraf ya da video mu çektiniz? Buraya ekleyin, Aile Fotoğrafları bölümünde görünsün.',
    upName: 'Adınız (isteğe bağlı)',
    upNamePh: 'örn. Ayşe',
    upCode: 'Yükleme kodu',
    upCodePh: 'Davetiyenizdeki kod',
    upChoose: 'Fotoğraf ve video seçin',
    upDrag: 'ya da buraya sürükleyin · boyut sınırı yok',
    upBtn: 'Yükle',
    upBusy: 'Yükleniyor… lütfen bu sayfayı kapatmayın.',
    upDone: 'Teşekkürler! ♡',
    upSee: 'Galeriye bakın',
    upFailed: '{n} dosya yüklenemedi. Tekrar denemek için Yükle\'ye dokunun.',
    upNeedCode: 'Lütfen davetiyenizdeki yükleme kodunu girip tekrar deneyin.',
    stDone: 'Tamam',
    stFail: 'Hata'
  },
  en: {
    _name: 'English', _html: 'en',
    title: 'Dilfiraz & Umit · 06.12.2026',
    engaged: "We're engaged",
    scroll: 'Scroll',
    navPro: 'Professional',
    navFamily: 'Family',
    navShare: 'Share yours',
    proTitle: 'Professional Photos',
    proSub: '6 December 2026',
    proEmpty: 'The professional photos are on their way.',
    famTitle: 'Family Photos',
    famSub: 'Shared by our family & friends',
    famEmpty: 'Be the first to share a photo.',
    ctaKicker: 'Were you there?',
    ctaTitle: 'Share your photos & videos',
    ctaSub: 'Add them to our Family Photos',
    ctaBtn: 'Upload',
    thanks: 'Thank you for celebrating with us',
    close: 'Close',
    download: 'Download',
    upTitle: 'Share your photos',
    upBack: '← Back to gallery',
    upIntro: 'Took photos or videos at our engagement? Add them here and they will appear in our Family Photos.',
    upName: 'Your name (optional)',
    upNamePh: 'e.g. Ayşe',
    upCode: 'Upload code',
    upCodePh: 'From your invitation',
    upChoose: 'Choose photos & videos',
    upDrag: 'or drag them here · any size',
    upBtn: 'Upload',
    upBusy: 'Uploading… please keep this page open.',
    upDone: 'Thank you! ♡',
    upSee: 'See the gallery',
    upFailed: "{n} file(s) didn't upload. Tap Upload to try again.",
    upNeedCode: 'Please enter the upload code from your invitation, then try again.',
    stDone: 'Done',
    stFail: 'Failed'
  },
  fr: {
    _name: 'Français', _html: 'fr',
    title: 'Dilfiraz & Umit · 06.12.2026',
    engaged: 'Nous sommes fiancés',
    scroll: 'Défiler',
    navPro: 'Professionnelles',
    navFamily: 'Famille',
    navShare: 'Partager',
    proTitle: 'Photos professionnelles',
    proSub: '6 décembre 2026',
    proEmpty: 'Les photos professionnelles arrivent bientôt.',
    famTitle: 'Photos de famille',
    famSub: 'Partagées par notre famille et nos amis',
    famEmpty: 'Soyez le premier à partager une photo.',
    ctaKicker: 'Vous étiez là ?',
    ctaTitle: 'Partagez vos photos et vidéos',
    ctaSub: 'Ajoutez-les à nos photos de famille',
    ctaBtn: 'Envoyer',
    thanks: 'Merci d\'avoir célébré avec nous',
    close: 'Fermer',
    download: 'Télécharger',
    upTitle: 'Partagez vos photos',
    upBack: '← Retour à la galerie',
    upIntro: 'Vous avez pris des photos ou des vidéos lors de nos fiançailles ? Ajoutez-les ici, elles apparaîtront dans nos photos de famille.',
    upName: 'Votre nom (facultatif)',
    upNamePh: 'ex. Ayşe',
    upCode: 'Code d\'envoi',
    upCodePh: 'Indiqué sur votre invitation',
    upChoose: 'Choisissez photos et vidéos',
    upDrag: 'ou glissez-les ici · toutes tailles',
    upBtn: 'Envoyer',
    upBusy: 'Envoi en cours… merci de garder cette page ouverte.',
    upDone: 'Merci ! ♡',
    upSee: 'Voir la galerie',
    upFailed: '{n} fichier(s) n\'ont pas pu être envoyés. Appuyez sur Envoyer pour réessayer.',
    upNeedCode: 'Veuillez saisir le code indiqué sur votre invitation, puis réessayer.',
    stDone: 'Terminé',
    stFail: 'Échec'
  }
};

const LANG_ORDER = ['tr', 'en', 'fr'];

// Simple SVG flags (work on every device, unlike flag emoji on Windows)
const FLAGS = {
  tr: '<svg viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#E30A17"/><circle cx="11" cy="10" r="5" fill="#fff"/><circle cx="12.25" cy="10" r="4" fill="#E30A17"/><polygon fill="#fff" points="16.9,10 19.86,9.04 18.03,11.56 18.03,8.44 19.86,10.96"/></svg>',
  en: '<svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="ukc"><path d="M0,0 v30 h60 v-30 z"/></clipPath><clipPath id="ukt"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z"/></clipPath><g clip-path="url(#ukc)"><path d="M0,0 v30 h60 v-30 z" fill="#012169"/><path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#ukt)" stroke="#C8102E" stroke-width="4"/><path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/><path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/></g></svg>',
  fr: '<svg viewBox="0 0 3 2" aria-hidden="true"><rect width="1" height="2" fill="#002395"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ED2939"/></svg>'
};

function pickLang() {
  try {
    const saved = localStorage.getItem('du_lang');
    if (saved && I18N[saved]) return saved;
  } catch (e) {}
  const nav = (navigator.languages || [navigator.language || 'en']).map(l => l.slice(0, 2).toLowerCase());
  return nav.find(l => I18N[l]) || 'en';
}

let LANG = pickLang();
const t = (key, vars = {}) => {
  let s = (I18N[LANG] && I18N[LANG][key]) ?? I18N.en[key] ?? key;
  for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
};

function applyLang() {
  document.documentElement.lang = I18N[LANG]._html;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  const titleKey = document.body.dataset.titleKey;
  if (titleKey) document.title = t(titleKey);
  renderSwitchers();
  document.dispatchEvent(new CustomEvent('langchange', { detail: LANG }));
}

function setLang(l) {
  LANG = l;
  try { localStorage.setItem('du_lang', l); } catch (e) {}
  applyLang();
}

function renderSwitchers() {
  document.querySelectorAll('.lang-switch').forEach(box => {
    box.innerHTML = '';
    const btn = document.createElement('button');
    btn.className = 'lang-current';
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'true');
    btn.innerHTML = `<span class="flag">${FLAGS[LANG]}</span><span class="lname">${I18N[LANG]._name}</span><span class="caret">▾</span>`;
    const menu = document.createElement('div');
    menu.className = 'lang-menu';
    LANG_ORDER.forEach(l => {
      const o = document.createElement('button');
      o.type = 'button';
      o.className = 'lang-opt' + (l === LANG ? ' on' : '');
      o.innerHTML = `<span class="flag">${FLAGS[l]}</span><span>${I18N[l]._name}</span>`;
      o.onclick = e => { e.stopPropagation(); box.classList.remove('open'); setLang(l); };
      menu.appendChild(o);
    });
    btn.onclick = e => {
      e.stopPropagation();
      const open = box.classList.contains('open');
      document.querySelectorAll('.lang-switch.open').forEach(b => b.classList.remove('open'));
      if (!open) box.classList.add('open');
    };
    box.append(btn, menu);
  });
}
document.addEventListener('click', () => document.querySelectorAll('.lang-switch.open').forEach(b => b.classList.remove('open')));

// Shared styles for the switcher
(function () {
  const css = `
  .lang-switch { position: relative; z-index: 30; font-family: 'Jost', system-ui, sans-serif; }
  .lang-current { display: inline-flex; align-items: center; gap: 8px; background: transparent; border: 1px solid rgba(128,112,100,.35);
    border-radius: 999px; padding: 6px 12px 6px 8px; cursor: pointer; color: inherit; font: inherit; font-size: 13px; letter-spacing: .04em; }
  .lang-current:hover { border-color: #a8875a; }
  .lang-switch .flag { width: 20px; height: 14px; display: inline-block; border-radius: 2px; overflow: hidden; box-shadow: 0 0 0 1px rgba(0,0,0,.08); flex: none; }
  .lang-switch .flag svg { width: 100%; height: 100%; display: block; }
  .lang-switch .caret { font-size: 10px; opacity: .6; }
  .lang-menu { display: none; position: absolute; right: 0; top: calc(100% + 6px); background: #fff; color: #221d1a; border: 1px solid #e4dbd1;
    border-radius: 6px; box-shadow: 0 10px 30px rgba(0,0,0,.12); padding: 6px; min-width: 160px; }
  .lang-switch.open .lang-menu { display: block; }
  .lang-opt { display: flex; align-items: center; gap: 10px; width: 100%; background: none; border: none; padding: 9px 10px; border-radius: 4px;
    cursor: pointer; font: inherit; font-size: 14px; color: inherit; text-align: left; }
  .lang-opt:hover { background: #f7f3ee; }
  .lang-opt.on { font-weight: 400; color: #a8875a; }
  @media (max-width: 640px) { .lang-switch .lname, .lang-switch .caret { display: none; } .lang-current { padding: 6px; } .lang-menu .lang-opt span { display: inline; } }
  `;
  const s = document.createElement('style');
  s.textContent = css;
  document.head.appendChild(s);
})();

document.addEventListener('DOMContentLoaded', applyLang);

// Time on site: counts only while the page is on screen, sent when the visitor leaves or switches away.
// Also tells the dashboard which language the visitor chose.
(function () {
  const p = location.pathname;
  const page = p.startsWith('/upload') ? '/upload' : (p === '/' || p === '/index.html') ? '/' : null;
  if (!page) return;
  let shownAt = document.visibilityState === 'visible' ? Date.now() : null;
  function flush() {
    if (shownAt === null) return;
    const secs = Math.round((Date.now() - shownAt) / 1000);
    shownAt = null;
    if (secs < 1) return;
    const body = JSON.stringify({ kind: 'time', key: page, value: Math.min(secs, 7200), extra: LANG });
    try { navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' })); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(); else shownAt = Date.now();
  });
  window.addEventListener('pagehide', flush);
})();
