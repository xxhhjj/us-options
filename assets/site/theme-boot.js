/* 极小体积：在 <head> 尽早执行，防止明暗主题闪烁。
 * Google 代码 / AdSense 由构建期 inject-seo.mjs 写入 <!-- ga:auto --> / <!-- adsense:auto -->，
 * 勿在此重复加载 gtag。
 * 同时写入 data-zh（hans|hant），供简繁切换按钮首屏样式。 */
(function () {
  try {
    var KEY = 'lianyanshe-theme';
    var t = localStorage.getItem(KEY);
    if (t !== 'dark' && t !== 'light') {
      t = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.style.colorScheme = t;
  } catch (e) {}
  try {
    var zh = localStorage.getItem('lianyanshe-zh-variant');
    if (zh === 'hant' || zh === 'tw' || zh === 'zh-TW' || zh === 'zh-Hant') zh = 'hant';
    else zh = 'hans';
    document.documentElement.setAttribute('data-zh', zh);
  } catch (e) {}
})();
