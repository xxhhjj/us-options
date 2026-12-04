/* 链研社 简繁切换（全站）
 * - 源文：简体（zh-CN / hans）
 * - 繁体：OpenCC cn→tw，懒加载 assets/site/vendor/opencc-cn2t.js
 * - 偏好：localStorage lianyanshe-zh-variant = hans | hant
 * - 按钮：.ls-lang-toggle / [data-zh-toggle]
 * - 跳过：.ignore-opencc
 */
(function () {
  'use strict';
  if (window.LianyansheZh && window.LianyansheZh.__ready) return;

  var KEY = 'lianyanshe-zh-variant';
  var OPENCC_SRC = 'assets/site/vendor/opencc-cn2t.js';
  var FROM_LANG = 'zh-CN';
  var TO_LANG = 'zh-TW';
  var root = document.documentElement;
  var handler = null;
  var loadPromise = null;
  var applying = false;

  function normalize(v) {
    if (v === 'hant' || v === 'tw' || v === 'zh-TW' || v === 'zh-Hant' || v === 'traditional') return 'hant';
    return 'hans';
  }

  function current() {
    var a = root.getAttribute('data-zh');
    if (a === 'hant' || a === 'hans') return a;
    try {
      return normalize(localStorage.getItem(KEY));
    } catch (e) {
      return 'hans';
    }
  }

  function persist(variant) {
    try {
      localStorage.setItem(KEY, variant);
    } catch (e) {}
    root.setAttribute('data-zh', variant);
  }

  function ensureHtmlLang() {
    /* 源文始终按简体挂 lang=zh-CN，便于 HTMLConverter 从 fromLang 匹配；
     * 转繁后由 convert() 改为 zh-TW。 */
    var lang = root.getAttribute('lang') || '';
    if (!lang || lang === 'zh' || lang === 'zh-Hans' || /^zh[-_]/i.test(lang) && lang !== FROM_LANG && lang !== TO_LANG) {
      root.setAttribute('lang', FROM_LANG);
    }
  }

  function syncButtons(variant) {
    var isHant = variant === 'hant';
    /* 按钮显示「将要切到」的另一侧，便于单击理解 */
    var label = isHant ? '简' : '繁';
    var hint = isHant ? '切换为简体中文' : '切換為繁體中文';
    document.querySelectorAll('.ls-lang-toggle, [data-zh-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(isHant));
      b.setAttribute('aria-label', hint);
      b.setAttribute('title', hint);
      b.setAttribute('data-zh-state', variant);
      var el = b.querySelector('.ls-lang-label');
      if (el) el.textContent = label;
      else if (!b.querySelector('svg')) b.textContent = label;
    });
  }

  function loadOpenCC() {
    if (window.OpenCC && typeof window.OpenCC.Converter === 'function') {
      return Promise.resolve(window.OpenCC);
    }
    if (loadPromise) return loadPromise;
    loadPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = OPENCC_SRC;
      s.async = true;
      s.onload = function () {
        if (window.OpenCC) resolve(window.OpenCC);
        else reject(new Error('OpenCC missing after load'));
      };
      s.onerror = function () {
        loadPromise = null;
        reject(new Error('Failed to load OpenCC'));
      };
      document.head.appendChild(s);
    });
    return loadPromise;
  }

  function getHandler(OpenCC) {
    if (handler) return handler;
    ensureHtmlLang();
    /* 始终从简体原文（zh-CN）出发，便于 restore */
    if (root.getAttribute('lang') === TO_LANG) {
      root.setAttribute('lang', FROM_LANG);
    } else if (!root.getAttribute('lang')) {
      root.setAttribute('lang', FROM_LANG);
    }
    var converter = OpenCC.Converter({ from: 'cn', to: 'tw' });
    handler = OpenCC.HTMLConverter(converter, root, FROM_LANG, TO_LANG);
    return handler;
  }

  function apply(variant, persistFlag) {
    variant = normalize(variant);
    if (applying) return Promise.resolve(variant);
    applying = true;

    var done = function () {
      if (persistFlag !== false) persist(variant);
      else root.setAttribute('data-zh', variant);
      syncButtons(variant);
      applying = false;
      try {
        window.dispatchEvent(new CustomEvent('lianyanshe:zh', { detail: { variant: variant } }));
      } catch (e) {}
      return variant;
    };

    if (variant === 'hans') {
      try {
        if (handler && typeof handler.restore === 'function') handler.restore();
      } catch (e) {}
      root.setAttribute('lang', FROM_LANG);
      return Promise.resolve(done());
    }

    /* hant */
    return loadOpenCC()
      .then(function (OpenCC) {
        var h = getHandler(OpenCC);
        /* 若 lang 已被改成 zh-TW，restore 后会回到 zh-CN，再 convert */
        try {
          if (root.getAttribute('lang') === TO_LANG && typeof h.restore === 'function') {
            h.restore();
          }
        } catch (e) {}
        if (root.getAttribute('lang') !== FROM_LANG) root.setAttribute('lang', FROM_LANG);
        h.convert();
        root.setAttribute('lang', TO_LANG);
        return done();
      })
      .catch(function (err) {
        applying = false;
        console.warn('[lang-variant]', err);
        /* 失败时保持简体 */
        persist('hans');
        syncButtons('hans');
        return 'hans';
      });
  }

  function toggle() {
    return apply(current() === 'hant' ? 'hans' : 'hant', true);
  }

  function boot() {
    ensureHtmlLang();
    var v = current();
    persist(v);
    syncButtons(v);
    if (v === 'hant') apply('hant', false);
  }

  if (!window.__lsZhClickBound) {
    window.__lsZhClickBound = true;
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest && e.target.closest('.ls-lang-toggle, [data-zh-toggle]');
      if (!btn) return;
      e.preventDefault();
      toggle();
    });
  }

  /* 动态注入内容（登录钮、SPA 片段）后：先 restore 再 convert，避免 lang=zh-TW 时扫不到新节点 */
  function reconvert() {
    var v = current();
    if (v !== 'hant') return Promise.resolve(v);
    return loadOpenCC()
      .then(function (OpenCC) {
        var h = getHandler(OpenCC);
        try {
          if (typeof h.restore === 'function') h.restore();
        } catch (e) {}
        if (root.getAttribute('lang') !== FROM_LANG) root.setAttribute('lang', FROM_LANG);
        h.convert();
        root.setAttribute('lang', TO_LANG);
        syncButtons('hant');
        return 'hant';
      })
      .catch(function (err) {
        console.warn('[lang-variant] reconvert', err);
        return v;
      });
  }

  window.LianyansheZh = {
    get: current,
    set: function (v) {
      return apply(v, true);
    },
    toggle: toggle,
    reconvert: reconvert,
    __ready: true,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
