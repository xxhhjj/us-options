/* content-loader: 兼容全量 content.js 与 core+分片懒加载 */
(function (global) {
  'use strict';

  function makePassthrough(content) {
    global.ContentLoader = {
      ensureSection: function () { return Promise.resolve(); },
      ensureChapter: function (type, key) {
        return Promise.resolve(content[type] && content[type][key]);
      },
      isLoaded: function () { return true; },
    };
  }

  var existing = global.CONTENT;
  if (existing && existing.beginner && Object.keys(existing.beginner).length) {
    var sk = Object.keys(existing.beginner)[0];
    var sample = existing.beginner[sk];
    if (sample && Array.isArray(sample.blocks) && sample.blocks.length) {
      makePassthrough(existing);
      return;
    }
  }

  var core = global.CONTENT_CORE;
  if (!core) {
    console.error('[content-loader] 缺少 CONTENT / CONTENT_CORE');
    global.ContentLoader = {
      ensureSection: function () { return Promise.reject(new Error('no content')); },
      ensureChapter: function () { return Promise.reject(new Error('no content')); },
      isLoaded: function () { return false; },
    };
    return;
  }

  var CONTENT = {
    intro: core.intro || {},
    glossary: core.glossary || {},
    resources: core.resources || {},
    beginner: Object.assign({}, core.beginner || {}),
    advanced: Object.assign({}, core.advanced || {}),
  };

  var loaded = { beginner: false, advanced: false };
  var inflight = {};
  var BASE = (function () {
    var cur = document.currentScript && document.currentScript.src;
    if (cur) return cur.replace(/[^/]+$/, '');
    return './content-chunks/';
  })();

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[data-content-chunk="' + src + '"]')) {
        resolve();
        return;
      }
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.dataset.contentChunk = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function mergeSection(type, full) {
    if (!full) return;
    Object.keys(full).forEach(function (k) { CONTENT[type][k] = full[k]; });
    loaded[type] = true;
  }

  function ensureSection(type) {
    if (loaded[type]) return Promise.resolve();
    if (inflight[type]) return inflight[type];
    var file = BASE + 'content-' + type + '.js';
    inflight[type] = loadScript(file).then(function () {
      if (type === 'beginner' && global.CONTENT_BEGINNER) mergeSection('beginner', global.CONTENT_BEGINNER);
      if (type === 'advanced' && global.CONTENT_ADVANCED) mergeSection('advanced', global.CONTENT_ADVANCED);
      delete inflight[type];
    });
    return inflight[type];
  }

  function chapterHasBody(type, key) {
    var ch = CONTENT[type] && CONTENT[type][key];
    return !!(ch && Array.isArray(ch.blocks) && ch.blocks.length);
  }

  function ensureChapter(type, key) {
    if (chapterHasBody(type, key)) return Promise.resolve(CONTENT[type][key]);
    return ensureSection(type).then(function () { return CONTENT[type][key]; });
  }

  global.CONTENT = CONTENT;
  global.CONTENT_ZH = CONTENT;
  global.ContentLoader = {
    ensureSection: ensureSection,
    ensureChapter: ensureChapter,
    isLoaded: function (type) { return !!loaded[type]; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
