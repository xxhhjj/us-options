/* lianyanshe 共享脚本：主题同步、Logo 切换
   - 使用事件委托，避免与 portal 双绑定导致切换失效
   - 可安全重复引入 */
(function () {
  'use strict';
  if (window.Lianyanshe && window.Lianyanshe.__ready) return;

  var KEY = 'lianyanshe-theme';
  var root = document.documentElement;

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function resolveTheme() {
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    return 'light';
  }

  function applyLogo(theme) {
    var isDark = theme === 'dark';
    var imgs = document.querySelectorAll('img[data-ls-logo], .brand-logo img, .pb-logo img, .ls-brand img');
    imgs.forEach(function (img) {
      var day = img.getAttribute('data-logo-day') || img.getAttribute('data-logo-light');
      var night = img.getAttribute('data-logo-night') || img.getAttribute('data-logo-dark');
      if (!day || !night) {
        var src = img.getAttribute('src') || '';
        var base = src.replace(/[^/]+$/, '') || './';
        day = day || base + 'logo-day-nav.webp';
        night = night || base + 'logo-night-nav.webp';
      }
      var next = isDark ? night : day;
      if (img.getAttribute('src') !== next) img.setAttribute('src', next);
      img.setAttribute('data-ls-logo', '1');
      img.setAttribute('data-logo-day', day);
      img.setAttribute('data-logo-night', night);
    });
  }

  function setTheme(theme, persist) {
    if (theme !== 'dark' && theme !== 'light') theme = 'light';
    var isDark = theme === 'dark';
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    try {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isDark ? '#1a1610' : '#b8763a');
    } catch (e) {}
    if (persist !== false) {
      try { localStorage.setItem(KEY, theme); } catch (e) {}
    }
    applyLogo(theme);

    var nextHint = isDark ? '切换到白天模式' : '切换到夜晚模式';
    var stateLabel = isDark ? '夜晚' : '白天';
    document.querySelectorAll('.ls-theme-toggle, .pb-theme').forEach(function (b) {
      b.setAttribute('aria-pressed', String(isDark));
      b.setAttribute('aria-label', nextHint);
      b.setAttribute('title', nextHint);
      var labelEl = b.querySelector('.pb-theme-label, .ls-theme-label, #theme-text');
      if (labelEl) labelEl.textContent = stateLabel;
    });

    // 同步页面自带主题按钮文案（若存在）
    try {
      var icon = document.getElementById('theme-icon');
      var text = document.getElementById('theme-text');
      var label = document.getElementById('theme-label');
      if (icon) icon.textContent = isDark ? '☾' : '☀';
      if (text) text.textContent = stateLabel;
      if (label) label.textContent = isDark ? '暗色' : '亮色';
      var themeBtn = document.getElementById('theme-btn');
      if (themeBtn) themeBtn.textContent = isDark ? '☀️' : '🌙';
    } catch (e) {}
    try {
      window.dispatchEvent(new CustomEvent('lianyanshe:theme', { detail: { theme: theme } }));
    } catch (e) {}
  }

  /* 尽早初始化 */
  setTheme(resolveTheme(), false);

  /* 事件委托：portal 注入的按钮也能点到，且不会双绑 */
  if (!window.__lsThemeClickBound) {
    window.__lsThemeClickBound = true;
    document.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest && e.target.closest('.ls-theme-toggle, .pb-theme');
      if (!btn) return;
      // 页面自带 #theme-toggle.theme-toggle 由页面脚本处理，避免抢事件
      if (btn.id === 'theme-toggle' && !btn.classList.contains('ls-theme-toggle') && !btn.classList.contains('pb-theme')) {
        return;
      }
      e.preventDefault();
      setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
    });
  }

  /* 右上角「收藏本站」：顶栏 / 门户内按钮 + 说明浮层（浏览器不允许脚本直接加书签） */
  var SITE_HOST = 'lianyanshe.com';
  function isMacLike() {
    try {
      return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '') ||
        /Mac OS|iPhone|iPad/i.test(navigator.userAgent || '');
    } catch (e) {
      return false;
    }
  }
  function mountBookmarkSiteBtn() {
    if (document.getElementById('ls-bookmark-wrap')) return;

    var wrap = document.createElement('div');
    wrap.id = 'ls-bookmark-wrap';
    wrap.className = 'ls-bookmark-wrap';
    var kbdMain = isMacLike() ? '⌘D' : 'Ctrl+D';
    var kbdAlt = isMacLike() ? 'Ctrl+D' : '⌘D';
    wrap.innerHTML =
      '<button type="button" class="ls-bookmark-btn" id="ls-bookmark-btn" ' +
        'aria-haspopup="dialog" aria-expanded="false" aria-controls="ls-bookmark-panel" ' +
        'title="收藏本站 lianyanshe.com">' +
        '<span class="ls-bookmark-ico" aria-hidden="true">★</span>' +
        '<span class="ls-bookmark-label">收藏本站</span>' +
      '</button>' +
      '<div class="ls-bookmark-panel" id="ls-bookmark-panel" role="dialog" ' +
        'aria-label="如何收藏本站" hidden>' +
        '<strong class="ls-bookmark-title">收藏本站</strong>' +
        '<p>按键盘 <kbd>' + kbdMain + '</kbd> 加入浏览器书签，下次直接打开官网。</p>' +
        '<p style="margin:0;font-size:12px;color:var(--text-muted)">其他系统可用 <kbd>' + kbdAlt + '</kbd></p>' +
        '<div class="ls-bookmark-host">' +
          '<code>' + SITE_HOST + '</code>' +
          '<button type="button" class="ls-bookmark-copy" id="ls-bookmark-copy">复制</button>' +
        '</div>' +
      '</div>';

    var btn = wrap.querySelector('.ls-bookmark-btn');
    var panel = wrap.querySelector('.ls-bookmark-panel');
    var copyBtn = wrap.querySelector('.ls-bookmark-copy');

    function setOpen(open) {
      wrap.classList.toggle('is-open', open);
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (panel) {
        if (open) panel.removeAttribute('hidden');
        else panel.setAttribute('hidden', '');
      }
    }
    function toggle() {
      setOpen(!wrap.classList.contains('is-open'));
    }
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var done = function () {
          copyBtn.textContent = '已复制';
          copyBtn.classList.add('is-done');
          setTimeout(function () {
            copyBtn.textContent = '复制';
            copyBtn.classList.remove('is-done');
          }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(SITE_HOST).then(done).catch(function () {
            window.prompt('复制官网地址', SITE_HOST);
          });
        } else {
          window.prompt('复制官网地址', SITE_HOST);
          done();
        }
      });
    }
    document.addEventListener('click', function (e) {
      if (!wrap.classList.contains('is-open')) return;
      if (wrap.contains(e.target)) return;
      setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setOpen(false);
    });

    function place() {
      if (wrap.parentNode) return true;
      var actions = document.querySelector('.ls-topbar-actions');
      if (actions) {
        var lang = actions.querySelector('.ls-lang-toggle, [data-zh-toggle]');
        if (lang) actions.insertBefore(wrap, lang);
        else actions.appendChild(wrap);
        return true;
      }
      var portal = document.querySelector('[data-portal-host]');
      if (portal && portal.childNodes.length) {
        var pLang = portal.querySelector('.pb-lang, .ls-lang-toggle, [data-zh-toggle]');
        if (pLang) portal.insertBefore(wrap, pLang);
        else {
          var theme = portal.querySelector('.pb-theme, .ls-theme-toggle');
          if (theme) portal.insertBefore(wrap, theme);
          else portal.appendChild(wrap);
        }
        return true;
      }
      return false;
    }

    if (!place()) {
      // 门户脚本可能稍晚注入：短重试，再退化为固定右上角
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (place() || tries >= 20) {
          clearInterval(timer);
          if (!wrap.parentNode) {
            wrap.classList.add('ls-bookmark-fixed');
            (document.body || document.documentElement).appendChild(wrap);
          }
        }
      }, 50);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountBookmarkSiteBtn);
  } else {
    mountBookmarkSiteBtn();
  }

  window.Lianyanshe = {
    setTheme: setTheme,
    getTheme: currentTheme,
    applyLogo: applyLogo,
    mountBookmarkBar: mountBookmarkSiteBtn,
    mountBookmarkSiteBtn: mountBookmarkSiteBtn,
    __ready: true
  };

  /* 简繁切换：全站懒挂载（首页 / 栏目页有 lianyanshe.js 即可） */
  if (!window.LianyansheZh && !document.querySelector('script[src*="lang-variant"]')) {
    var zs = document.createElement('script');
    zs.src = 'assets/site/lang-variant.js';
    zs.defer = true;
    document.head.appendChild(zs);
  }

  function loadReferralLinks() {
    if (document.querySelector('script[src*="referral-links"]')) return;
    var rs = document.createElement('script');
    rs.src = 'assets/site/referral-links.js';
    rs.async = false;
    document.head.appendChild(rs);
  }

  /* 书籍频道统一外壳：先完成阅读轨道，再把推荐卡放进稳定的文末容器。 */
  var referralPath = window.location && window.location.pathname || '/';
  var isBooksPath = /^\/books(?:\/|$)/.test(referralPath);
  if (isBooksPath) {
    if (!document.querySelector('link[href*="books-unified.css"]')) {
      var booksCss = document.createElement('link');
      booksCss.rel = 'stylesheet';
      booksCss.href = 'assets/site/books-unified.css?v=20261122-a';
      document.head.appendChild(booksCss);
    }
    var existingBooksScript = document.querySelector('script[src*="books-unified.js"]');
    if (!existingBooksScript) {
      var booksScript = document.createElement('script');
      booksScript.src = 'assets/site/books-unified.js';
      booksScript.async = false;
      booksScript.addEventListener('load', loadReferralLinks, { once: true });
      document.head.appendChild(booksScript);
    }
  }

  /* 仅在可能包含交易内容的站点区域加载；具体页面与展示模式由 referral-links.js 单一配置决定 */
  var referralArea = /^\/(?:courses|stockanalysis|datadashboard|holdings|reports|ai-cycle|books)(?:\/|$)/;
  if (referralArea.test(referralPath)) {
    if (!isBooksPath || document.querySelector('script[src*="books-unified.js"]')) loadReferralLinks();
  }

  /* 全站分享、反馈与合作收束：独立资源，避免各栏目重复实现。 */
  if (!document.documentElement.hasAttribute('data-ls-no-engagement')) {
    if (!document.querySelector('link[href*="site-engagement.css"]')) {
      var engagementCss = document.createElement('link');
      engagementCss.rel = 'stylesheet';
      engagementCss.href = 'assets/site/site-engagement.css?v=20260831a';
      engagementCss.setAttribute('data-ls-engagement-style', '1');
      document.head.appendChild(engagementCss);
    }
    if (!document.querySelector('script[src*="site-engagement.js"]')) {
      var engagementScript = document.createElement('script');
      engagementScript.src = 'assets/site/site-engagement.js?v=20260831a';
      engagementScript.defer = true;
      document.head.appendChild(engagementScript);
    }
  }

  /* 栏目页与研报页：完整页脚目录、研报芯片与相关阅读。 */
  if (!document.documentElement.hasAttribute('data-ls-no-connections')) {
    if (!document.querySelector('link[href*="site-connections.css"]')) {
      var connectionsCss = document.createElement('link');
      connectionsCss.rel = 'stylesheet';
      connectionsCss.href = 'assets/site/site-connections.css?v=20261201-p0';
      connectionsCss.setAttribute('data-ls-connections-style', '1');
      document.head.appendChild(connectionsCss);
    }
    if (!document.querySelector('script[src*="site-connections.js"]')) {
      var connectionsScript = document.createElement('script');
      connectionsScript.src = 'assets/site/site-connections.js?v=20261201-p0';
      connectionsScript.defer = true;
      document.head.appendChild(connectionsScript);
    }
  }
})();
