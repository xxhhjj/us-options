/* lianyanshe 门户顶栏注入
   主题切换统一由 lianyanshe.js 事件委托处理（禁止本文件再绑 click，否则会切换两次抵消）。
   资源路径一律用站点根绝对路径，避免 books/子目录 等嵌套页 404。 */
(function () {
  var host = document.querySelector('[data-portal-host]');
  if (!host || host.__portalReady) return;
  host.__portalReady = true;

  var KEY = 'lianyanshe-theme';
  var root = document.documentElement;
  var pref = null;
  try { pref = localStorage.getItem(KEY); } catch (e) {}
  if (pref !== 'dark' && pref !== 'light') {
    pref = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  root.setAttribute('data-theme', pref);
  root.style.colorScheme = pref;
  host.setAttribute('data-pb-theme', pref);

  var color = host.dataset.color || '#b8763a';
  var name = host.dataset.name || '';
  var isDark = pref === 'dark';
  var day = 'assets/brand/logo-day-nav.webp';
  var night = 'assets/brand/logo-night-nav.webp';
  var logoSrc = isDark ? night : day;
  var homeHref = host.dataset.home || '/';
  var backHref = host.dataset.back || homeHref;
  var backLabel = host.dataset.backLabel || '← 返回';

  var themeHint = isDark ? '切换到白天模式' : '切换到夜晚模式';
  var zhPref = 'hans';
  try {
    var zv = localStorage.getItem('lianyanshe-zh-variant');
    if (zv === 'hant' || zv === 'tw' || zv === 'zh-TW' || zv === 'zh-Hant') zhPref = 'hant';
  } catch (e) {}
  var langLabel = zhPref === 'hant' ? '简' : '繁';
  var langHint = zhPref === 'hant' ? '切换为简体中文' : '切換為繁體中文';

  host.innerHTML =
    '<a class="pb-home" href="' + homeHref + '" aria-label="链研社 首页">' +
      '<span class="pb-logo"><img data-ls-logo="1" data-logo-day="' + day + '" data-logo-night="' + night + '" src="' + logoSrc + '" alt="链研社" width="120" height="38" decoding="async" fetchpriority="high"></span>' +
    '</a>' +
    '<span class="pb-sep">›</span>' +
    '<span class="pb-name" style="--pb-chip:' + color + '">' +
      '<span class="pb-chip"></span>' + name +
    '</span>' +
    '<span class="pb-spacer"></span>' +
    '<button type="button" class="pb-lang ls-lang-toggle" data-zh-toggle data-zh-state="' + zhPref + '" aria-label="' + langHint + '" title="' + langHint + '" aria-pressed="' + String(zhPref === 'hant') + '">' +
      '<span class="ls-lang-label">' + langLabel + '</span>' +
    '</button>' +
    '<button type="button" class="pb-theme ls-theme-toggle" aria-label="' + themeHint + '" title="' + themeHint + '" aria-pressed="' + String(isDark) + '">' +
      '<svg class="ls-ico-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>' +
      '<svg class="ls-ico-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>' +
    '</button>' +
    '<a class="pb-back" href="' + backHref + '">' + backLabel + '</a>';

  window.addEventListener('lianyanshe:theme', function (e) {
    var t = e && e.detail && e.detail.theme;
    if (!t) return;
    host.setAttribute('data-pb-theme', t);
    var img = host.querySelector('.pb-logo img');
    if (img) img.src = t === 'dark' ? night : day;
  });

  if (!window.Lianyanshe) {
    var existing = document.querySelector('script[src*="lianyanshe.js"]');
    if (!existing) {
      var s = document.createElement('script');
      s.src = 'assets/site/lianyanshe.js';
      s.defer = true;
      document.head.appendChild(s);
    }
  } else if (typeof window.Lianyanshe.setTheme === 'function') {
    window.Lianyanshe.setTheme(window.Lianyanshe.getTheme(), false);
  }

  // Google 登录 UI（栏目页顶栏）
  if (!window.LysAuth) {
    var authExisting = document.querySelector('script[src*="auth.js"]');
    if (!authExisting) {
      var as = document.createElement('script');
      as.src = 'assets/site/auth.js?v=20260825search';
      as.defer = true;
      document.head.appendChild(as);
    }
  } else if (typeof window.LysAuth.refresh === 'function') {
    window.LysAuth.refresh();
  }

  // 简繁切换（全站）
  if (!window.LianyansheZh) {
    var zhExisting = document.querySelector('script[src*="lang-variant"]');
    if (!zhExisting) {
      var zs = document.createElement('script');
      zs.src = 'assets/site/lang-variant.js';
      zs.defer = true;
      document.head.appendChild(zs);
    }
  } else if (typeof window.LianyansheZh.reconvert === 'function') {
    /* portal 注入后若已是繁体，再扫一遍顶栏文案 */
    try {
      if (window.LianyansheZh.get() === 'hant') window.LianyansheZh.reconvert();
    } catch (e) {}
  }
})();
