// ============ Markdown 块渲染器 ============
// 支持：h2/h3/h4, p, ul/ol(嵌套), quote, code, table, hr
// 引号（英文/中文）已在 build_content.py 中处理
const MarkdownRenderer = {
  render(blocks) {
    if (!blocks || !blocks.length) return '';
    // 去掉开头的连续 hr（一般是 H1 后的若干 ---）
    let startIdx = 0;
    while (startIdx < blocks.length && blocks[startIdx].type === 'hr') startIdx++;
    return blocks.slice(startIdx).map(b => this.renderBlock(b)).join('\n');
  },
  
  renderBlock(b) {
    switch (b.type) {
      case 'h1': return `<h2 class="md-h1">${b.text}</h2>`;
      case 'h2': return `<h2>${b.text}</h2>`;
      case 'h3': return `<h3>${b.text}</h3>`;
      case 'h4': return `<h4>${b.text}</h4>`;
      case 'p':  return `<p>${b.text}</p>`;
      case 'hr': return `<hr class="md-hr">`;
      case 'code': return `<pre class="md-code"><code>${this.escapeCode(b.content)}</code></pre>`;
      case 'quote': return `<blockquote class="md-quote">${b.content}</blockquote>`;
      case 'ul': return this.renderList(b.items, 'ul');
      case 'ol': return `<ol>${b.items.map(it => `<li>${it.text || it}</li>`).join('')}</ol>`;
      case 'table': return this.renderTable(b.rows);
      case 'lesson-chart': return this.renderLessonChart(b);
      default: return '';
    }
  },

  renderLessonChart(b) {
    const name = (b.name || b.id || '').replace(/"/g, '&quot;');
    const title = (b.title || '').replace(/"/g, '&quot;');
    const caption = (b.caption || b.title || '').replace(/"/g, '&quot;');
    const kind = (b.kind || '').replace(/"/g, '&quot;');
    const label = b.title || b.name || '示意图';
    return `<figure class="lesson-chart-figure">
      <div class="lesson-chart-frame" data-lesson-chart
        data-chart-name="${name}"
        data-chart-caption="${caption || title}"
        data-chart-kind="${kind}"
        aria-label="${label.replace(/"/g, '&quot;')}"></div>
      <figcaption class="lesson-chart-cap">${this.escapeCode(b.caption || b.title || '')}</figcaption>
    </figure>`;
  },
  
  renderList(items, tag) {
    if (!items || !items.length) return '';
    // 简单实现：按 indent 缩进，indent=0 用外层 tag
    let html = '';
    let curIndent = -1;
    let curOpen = [];
    const closeTo = (target) => {
      while (curOpen.length > target + 1) {
        html += `</${curOpen.pop()}>`;
      }
    };
    for (const item of items) {
      if (item.indent > curIndent) {
        // 缩进增加，开新 ul
        const newTag = 'ul';
        html += `<${newTag}>`;
        curOpen.push(newTag);
        curIndent = item.indent;
      } else if (item.indent < curIndent) {
        closeTo(item.indent);
        curIndent = item.indent;
      }
      html += `<li>${item.text}</li>`;
    }
    while (curOpen.length) html += `</${curOpen.pop()}>`;
    return html;
  },
  
  renderTable(rows) {
    if (!rows || !rows.length) return '';
    const first = rows[0];
    // 第一行一定是表头
    const header = first.map(c => `<th>${c}</th>`).join('');
    const body = rows.slice(1).map(r => 
      `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`
    ).join('');
    return `<div class="table-wrap"><table class="data-table"><thead><tr>${header}</tr></thead><tbody>${body}</tbody></table></div>`;
  },
  
  escapeCode(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },
};

// ============ 主应用：路由 + 渲染 ============
const App = {
  currentPage: 'home',
  currentChapter: null,
  _suppressHash: false,   // 防止 navigate → hashchange → navigate 递归

  init() {
    if (!window.CONTENT || !CONTENT.beginner || !Object.keys(CONTENT.beginner).length) {
      console.error('[App] CONTENT 未加载');
      const main = document.getElementById('main-content');
      if (main) main.innerHTML = '<div class="content-page" style="padding:48px 24px"><h2>内容加载失败</h2><p>请确认 content-chunks/content-core.js 与 content-loader.js 可访问。可在本目录执行：<code>node build_content.js</code></p></div>';
      return;
    }
    this.bindNav();
    this.bindSearch();
    this.bindTheme();
    this.bindToolCards();
    this.bindActionCards();
    this.bindHash();
    // 解析初始 hash → 直达对应页
    if (location.hash && location.hash.length > 2) {
      const route = this.parseHash(location.hash);
      if (route) { this.navigate(route, { push: false }); return; }
    }
    this.renderHome();
    this.updateDocumentMeta({ page: 'home' });
  },

  // ============ 路由中枢 ============
  // route: { page: 'home'|'beginner'|'advanced'|'interactive'|'glossary'|'resources', key? }
  
  /** 懒加载章节正文后再渲染 */
  _withChapter(type, key, fn) {
    const run = () => { try { fn(); } catch (e) { console.error(e); } };
    if (window.ContentLoader && typeof ContentLoader.ensureChapter === 'function') {
      const main = document.getElementById('main-content');
      if (main) {
        main.innerHTML = '<div class="content-page" style="padding:48px 24px;color:var(--text-muted)">加载章节…</div>';
      }
      ContentLoader.ensureChapter(type, key).then(run).catch(function (e) {
        console.error(e);
        if (main) main.innerHTML = '<div class="content-page" style="padding:48px 24px;color:var(--accent-put)">章节加载失败，请刷新重试</div>';
      });
    } else {
      run();
    }
  },

  navigate(route, opts = {}) {
    const { push = true } = opts;
    const { page, key } = route;

    // 1. 写 hash（不触发自身 hashchange 回环）
    if (push) {
      const hash = this.toHash(route);
      if (location.hash !== hash) {
        this._suppressHash = true;
        location.hash = hash;
        setTimeout(() => { this._suppressHash = false; }, 60);
      }
    }

    // 2. 切 nav active
    this.setActiveNav(route);

    // 3. breadcrumb + 滚顶
    this.updateBreadcrumb(page, route.chapter, route.tool, route.group);
    document.getElementById('main-content').scrollTop = 0;

    // 4. 实际渲染 + 文档 title/meta（章节懒加载完成后补一次）
    const after = () => this.updateDocumentMeta(route);
    if (page === 'home') { this.renderHome(); after(); }
    else if (page === 'beginner') {
      this._withChapter('beginner', key, () => { this.renderBeginner(key); after(); });
    }
    else if (page === 'interactive') { this.renderInteractive(key); after(); }
    else if (page === 'advanced') {
      if (key) this._withChapter('advanced', key, () => { this.renderAdvancedDetail(key); after(); });
      else { this.renderAdvanced(route.group); after(); }
    }
    else if (page === 'glossary') { this.renderGlossary(); after(); }
    else if (page === 'resources') { this.renderResources(); after(); }
    else after();

    this.currentPage = page;
    this.currentChapter = key;
    this.lastRoute = { page, key: route.key, chapter: route.chapter, tool: route.tool, group: route.group };

    // 移动端关闭抽屉
    if (window.innerWidth <= 1024) {
      V6.closeSidebar();
    }
  },

  /** 轻量 SEO：随路由更新 title / description / OG */
  updateDocumentMeta(route) {
    const brand = '美股期权 · 链研社';
    const homeTitle = '美股期权教程与交易规则 · 从 Call/Put、Greeks 到策略实战、仓位管理与风险控制 | 链研社';
    const homeDesc =
      '链研社美股期权教程共 68 篇，系统讲清 Call、Put、合约要素、交易规则、Greeks、隐含波动率与定价，并覆盖价差、铁鹰、仓位管理、止损、财报季 IV Crush 和展期自救。配套盈亏图、策略决策树与仓位计算器，适合从零建立可执行交易流程的投资者；强调最坏情形、风险预算与逐课复盘，内容仅供教育，不构成投资建议。';
    const C = typeof CONTENT !== 'undefined' ? CONTENT : {};
    const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    let pageTitle = homeTitle;
    let pageDesc = homeDesc;

    if (route && route.page && route.page !== 'home') {
      if (route.page === 'beginner' && route.key) {
        const ch = C.beginner && C.beginner[route.key];
        pageTitle = (ch && ch.title) || route.key;
        pageDesc = strip(ch && (ch.summary || ch.hook)) || pageDesc;
      } else if (route.page === 'advanced' && route.key) {
        const ch = C.advanced && C.advanced[route.key];
        pageTitle = (ch && ch.title) || route.key;
        pageDesc = strip(ch && (ch.summary || ch.hook)) || pageDesc;
      } else if (route.page === 'interactive') {
        const tool = route.key || route.tool;
        const names = {
          payoff: '盈亏计算器',
          greeks: '希腊字母',
          strategy: '策略对比',
          decision: '策略决策树',
          position: '仓位计算器',
        };
        pageTitle = names[tool] || '互动工具';
        pageDesc = `美股期权教程互动工具：${pageTitle}。在浏览器中直接练习，不构成投资建议。`;
      } else if (route.page === 'glossary') {
        pageTitle = (C.glossary && C.glossary.title) || '术语速查';
        pageDesc = strip(C.glossary && C.glossary.desc) || pageDesc;
      } else if (route.page === 'resources') {
        pageTitle = (C.resources && C.resources.title) || '学习资源';
        pageDesc = strip(C.resources && C.resources.desc) || pageDesc;
      }
      if (pageTitle && pageTitle !== homeTitle) {
        pageTitle = `${pageTitle} · ${brand}`;
      }
    }

    document.title = pageTitle;
    const setMeta = (sel, attr, name, content) => {
      if (!content) return;
      let el = document.querySelector(sel);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content.slice(0, 300));
    };
    setMeta('meta[name="description"]', 'name', 'description', pageDesc);
    setMeta('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    setMeta('meta[property="og:description"]', 'property', 'og:description', pageDesc);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', pageTitle);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', pageDesc);
  },

  // hash → route
  parseHash(hash) {
    // #/beginner/01-01  →  {page:'beginner', key:'01-01', chapter:'01-01'}
    // #/interactive/greeks → {page:'interactive', key:'greeks', tool:'greeks'}
    // #/advanced/04-01  →  {page:'advanced', key:'04-01'}  (详情页)
    // #/advanced/m7     →  {page:'advanced', group:'m7'}    (分组列表页)
    // #/glossary, #/resources, #/home
    const clean = hash.replace(/^#\/?/, '');
    if (!clean) return null;
    const parts = clean.split('/');
    const page = parts[0];
    const key = parts[1];
    const route = { page };
    if (key) {
      if (page === 'beginner') { route.key = key; route.chapter = key; }
      else if (page === 'interactive') { route.key = key; route.tool = key; }
      else if (page === 'advanced') {
        // m4-m10 是分组列表页，不作为 detail key
        if (/^m\d+$/.test(key)) { route.group = key; }
        else { route.key = key; route.group = key; }
      }
    }
    return route;
  },

  // route → hash
  toHash(route) {
    const { page, key } = route;
    if (key) return `#/${page}/${key}`;
    return `#/${page}`;
  },

  bindHash() {
    window.addEventListener('hashchange', () => {
      if (this._suppressHash) return;
      const route = this.parseHash(location.hash);
      if (route) this.navigate(route, { push: false });
    });
  },

  setActiveNav(route) {
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    let selector = null;
    if (route.page === 'home') {
      selector = `[data-page="home"]`;
    } else if (route.page === 'beginner' && route.chapter) {
      selector = `[data-page="beginner"][data-chapter="${route.chapter}"]`;
    } else if (route.page === 'interactive' && route.tool) {
      selector = `[data-page="interactive"][data-tool="${route.tool}"]`;
    } else if (route.page === 'advanced' && route.key) {
      // 反查 group：key 格式 "MM-NN"，按模块号映射
      const modNum = parseInt(route.key.split('-')[0]);
      let group = route.key;
      if (modNum === 4) group = 'm4';
      else if (modNum === 5) group = 'm5';
      else if (modNum === 6) group = 'm6';
      else if (modNum === 7) group = 'm7';
      else if (modNum === 8) group = 'm8';
      else if (modNum === 9) group = 'm9';
      else if (modNum === 10) group = 'm10';
      selector = `[data-page="advanced"][data-group="${group}"]`;
    } else if (route.page === 'glossary') {
      selector = `[data-page="glossary"]`;
    } else if (route.page === 'resources') {
      selector = `[data-page="resources"]`;
    }
    document.querySelector(selector)?.classList.add('active');
  },

  // ============ 通用入口解析 data-go ============
  parseGo(str) {
    // "beginner:01" → {page:'beginner', chapter:'01', key:'01'}
    // "interactive:greeks" → {page:'interactive', tool:'greeks', key:'greeks'}
    // "advanced:24" → {page:'advanced', key:'24'}
    // "glossary" / "resources" / "home"
    if (!str.includes(':')) return { page: str };
    const [page, key] = str.split(':');
    const route = { page, key };
    if (page === 'beginner') route.chapter = key;
    else if (page === 'interactive') route.tool = key;
    return route;
  },

  
  bindToolCards() {
    // 用事件委托（动态渲染的工具卡片也能用）
    document.addEventListener('click', (e) => {
      const card = e.target.closest('.tool-card');
      if (card) {
        const tool = card.dataset.tool;
        if (tool) this.navigate({ page: 'interactive', tool, key: tool });
      }
    });
  },
  
  bindActionCards() {
    // 统一处理可点击的 path-card / chapter-card / reason-card / action-card / inline-tool-card
    // data-go 属性指定跳转目标，全部走 navigate
    document.addEventListener('click', (e) => {
      const card = e.target.closest('[data-go]');
      if (!card) return;
      if (card.classList.contains('chapter-nav-btn')) return;
      // 排除 a.glossary-jump 之外的 a 标签里的子链接行为已单独处理
      if (card.tagName === 'A' && card.classList.contains('glossary-jump')) return;
      const target = card.dataset.go;
      const route = this.parseGo(target);
      e.preventDefault();
      this.navigate(route);
    });
  },
  
  bindNav() {
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', () => {
        const page = item.dataset.page;
        const chapter = item.dataset.chapter;
        const tool = item.dataset.tool;
        const group = item.dataset.group;

        const route = { page };
        if (page === 'beginner' && chapter) { route.chapter = chapter; route.key = chapter; }
        else if (page === 'interactive' && tool) { route.tool = tool; route.key = tool; }
        else if (page === 'advanced' && group) {
          // 点 group 时只跳到列表页（不带 key）
          this.navigate({ page: 'advanced', key: undefined, group });
          return;
        }
        this.navigate(route);
      });
    });
  },
  
  updateBreadcrumb(page, chapter, tool, group) {
    let pageName = '概览';
    const beginnerGroupNames = {
      '01-01': '模块一 入门筑基', '02-01': '模块二 定价原理', '03-01': '模块三 Greeks',
    };
    if (page === 'beginner') pageName = chapter ? `基础篇 / ${beginnerGroupNames[chapter] || chapter}` : '基础篇';
    else if (page === 'interactive') {
      const toolNames = { payoff: '盈亏计算器', greeks: '希腊字母', strategy: '策略对比', decision: '策略决策树', position: '仓位计算器' };
      pageName = `互动工具 / ${toolNames[tool] || ''}`;
    } else if (page === 'advanced') {
      const groupNames = {
        'm4': '模块四 策略大全', 'm5': '模块五 仓位管理', 'm6': '模块六 止损风控',
        'm7': '模块七 财报季', 'm8': '模块八 展期自救', 'm9': '模块九 交易系统', 'm10': '模块十 工具税务',
      };
      pageName = `系统教程 / ${groupNames[group] || ''}`;
    } else if (page === 'glossary') pageName = '附录 / 术语速查';
    else if (page === 'resources') pageName = '附录 / 学习资源';
    
    document.getElementById('top-breadcrumb').innerHTML = `<a data-go="home" href="#/home" class="breadcrumb-link">概览</a> <span class="breadcrumb-sep">/</span> ${pageName}`;
  },
  
  bindSearch() {
    const input = document.getElementById('search-input');
    const results = document.getElementById('search-results');
    let timer;
    let activeIdx = 0;

    const hideResults = () => {
      if (results) { results.hidden = true; results.innerHTML = ''; }
    };

    input.addEventListener('input', (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const q = e.target.value.trim();
        // 同时保留原有的 nav 过滤
        if (!q) {
          document.querySelectorAll('.nav-item').forEach(n => n.style.display = '');
          document.querySelectorAll('.nav-group').forEach(g => g.style.display = '');
          hideResults();
          return;
        }
        const lower = q.toLowerCase();
        document.querySelectorAll('.nav-item').forEach(n => {
          const text = n.textContent.toLowerCase();
          n.style.display = text.includes(lower) ? '' : 'none';
        });
        document.querySelectorAll('.nav-group').forEach(g => {
          const visible = Array.from(g.querySelectorAll('.nav-item')).some(n => n.style.display !== 'none');
          g.style.display = (visible || g.querySelector('.nav-group-title').textContent.toLowerCase().includes(lower)) ? '' : 'none';
        });
        // 渲染下拉
        if (results) {
          const hits = this.runSearch(q);
          this.renderSearchResults(hits, q);
          results.hidden = hits.length === 0 && q.length > 0 ? false : hits.length === 0;
          if (hits.length === 0) {
            results.innerHTML = `<div class="sr-empty">没有匹配「${this.escapeHtml(q)}」</div>`;
            results.hidden = false;
          }
          activeIdx = 0;
        }
      }, 150);
    });

    // 键盘交互：↑↓ 选择、Enter 跳转、Esc 关闭
    input.addEventListener('keydown', (e) => {
      if (!results || results.hidden) {
        if (e.key === 'Enter') {
          // 没有下拉时退化到 searchAndJump
          const q = input.value.trim();
          if (q) this.searchAndJump(q);
        }
        return;
      }
      const items = results.querySelectorAll('.search-result-item');
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        this._updateActiveResult(items, activeIdx);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        this._updateActiveResult(items, activeIdx);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const item = items[activeIdx];
        item?.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        hideResults();
        input.blur();
      }
    });

    // 失焦延迟关闭（给点击留时间）
    input.addEventListener('blur', () => {
      setTimeout(hideResults, 180);
    });
    input.addEventListener('focus', () => {
      if (input.value.trim() && results && !results.innerHTML) {
        // 重新触发一次
        input.dispatchEvent(new Event('input'));
      }
    });
  },

  _updateActiveResult(items, idx) {
    items.forEach((it, i) => it.classList.toggle('active', i === idx));
    items[idx]?.scrollIntoView({ block: 'nearest' });
  },

  escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  },

  // ---- 搜索索引 ----
  buildSearchIndex() {
    if (this._searchIndex) return this._searchIndex;
    // 懒加载模式下，搜索前确保模块在场（同步已加载则立即，否则先触发加载）
    if (window.ContentLoader && (!ContentLoader.isLoaded('beginner') || !ContentLoader.isLoaded('advanced'))) {
      if (!this._searchLoading) {
        this._searchLoading = true;
        Promise.all([
          ContentLoader.ensureSection('beginner'),
          ContentLoader.ensureSection('advanced'),
        ]).then(() => {
          this._searchIndex = null;
          this._searchLoading = false;
        }).catch(() => { this._searchLoading = false; });
      }
    }
    const idx = [];
    const push = (type, key, ch) => {
      if (!ch) return;
      // 提取正文纯文本
      let text = '';
      if (ch.blocks) {
        for (const b of ch.blocks) {
          if (b.type === 'h2' || b.type === 'h3' || b.type === 'h4' || b.type === 'p') text += ' ' + (b.text || '').replace(/<[^>]+>/g, '');
          else if (b.type === 'ul' || b.type === 'ol') (b.items||[]).forEach(it => text += ' ' + (it.text||'').replace(/<[^>]+>/g, ''));
          else if (b.type === 'code' || b.type === 'quote') text += ' ' + (b.content||'').replace(/<[^>]+>/g, '');
        }
      }
      idx.push({
        type, key,
        title: ch.title || '',
        hook: ch.hook || '',
        summary: ch.summary || '',
        text: text.slice(0, 4000),  // 限制长度避免内存爆炸
      });
    };
    Object.keys(CONTENT.beginner).sort().forEach(k => push('beginner', k, CONTENT.beginner[k]));
    Object.keys(CONTENT.advanced).sort().forEach(k => push('advanced', k, CONTENT.advanced[k]));
    // 术语表与资源也加入（按 h3 标题）
    if (CONTENT.glossary && CONTENT.glossary.blocks) {
      let term = '';
      let def = '';
      for (const b of CONTENT.glossary.blocks) {
        if (b.type === 'h3') { if (term) idx.push({ type:'glossary', key: term, title: term, hook:'', summary: def.slice(0,200), text: def }); term = b.text; def = ''; }
        else if (b.type === 'p' && term) def += ' ' + (b.text||'').replace(/<[^>]+>/g,'');
      }
      if (term) idx.push({ type:'glossary', key: term, title: term, hook:'', summary: def.slice(0,200), text: def });
    }
    this._searchIndex = idx;
    return idx;
  },

  runSearch(q) {
    if (!q || !q.trim()) return [];
    const idx = this.buildSearchIndex();
    const lower = q.toLowerCase();
    const hits = [];
    for (const item of idx) {
      const inTitle = (item.title || '').toLowerCase().includes(lower);
      const inHook = (item.hook || '').toLowerCase().includes(lower);
      const inSummary = (item.summary || '').toLowerCase().includes(lower);
      const inText = (item.text || '').toLowerCase().includes(lower);
      if (inTitle || inHook || inSummary || inText) {
        let score = 0;
        if (inTitle) score += 10;
        if (inHook) score += 5;
        if (inSummary) score += 3;
        if (inText) score += 1;
        hits.push({ ...item, score });
      }
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, 8);
  },

  renderSearchResults(hits, q) {
    const results = document.getElementById('search-results');
    if (!results) return;
    if (!hits.length) { results.innerHTML = ''; return; }
    const sourceLabel = (type) => {
      if (type === 'beginner') return '基础篇';
      if (type === 'advanced') return '系统教程';
      if (type === 'glossary') return '术语';
      return '';
    };
    const snippet = (item, q) => {
      const hay = item.summary || item.hook || item.text || '';
      const lower = hay.toLowerCase();
      const i = lower.indexOf(q.toLowerCase());
      if (i < 0) return this.escapeHtml(hay.slice(0, 60));
      const start = Math.max(0, i - 25);
      const end = Math.min(hay.length, i + q.length + 35);
      const snip = (start > 0 ? '…' : '') + hay.slice(start, end) + (end < hay.length ? '…' : '');
      return this.highlightTerm(this.escapeHtml(snip), q);
    };
    results.innerHTML = hits.map((h, i) => {
      const title = this.highlightTerm(this.escapeHtml(h.title || h.key), q);
      return `
        <div class="search-result-item${i === 0 ? ' active' : ''}" data-idx="${i}">
          <div class="sr-title">${title}</div>
          <div class="sr-meta">${sourceLabel(h.type)} · ${h.type === 'glossary' ? '术语' : h.key}</div>
        </div>
      `;
    }).join('');
    // 绑定点击
    results.querySelectorAll('.search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        const idx = parseInt(item.dataset.idx);
        const hit = hits[idx];
        if (hit.type === 'glossary') {
          this.navigate({ page: 'glossary' });
          setTimeout(() => {
            // 在术语页搜索
            const main = document.getElementById('main-content');
            const re = new RegExp(this.escapeRegex(hit.key), 'i');
            const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              if (re.test(walker.currentNode.textContent)) {
                const top = walker.currentNode.parentElement.offsetTop - 80;
                document.getElementById('main-content').scrollTo({ top, behavior: 'smooth' });
                break;
              }
            }
          }, 200);
        } else {
          this.navigate({ page: hit.type, key: hit.key });
        }
        // 清空 / 收起
        const input = document.getElementById('search-input');
        if (input) { input.value = ''; }
        results.hidden = true;
        document.querySelectorAll('.nav-item').forEach(n => n.style.display = '');
        document.querySelectorAll('.nav-group').forEach(g => g.style.display = '');
      });
    });
  },

  escapeRegex(s) {
    // 转义正则元字符；用函数回调避免 $& 在模板里被误解释
    const re = /[.*+?^${}()|[\]\\]/g;
    return String(s).replace(re, (m) => '\\' + m);
  },
  highlightTerm(html, q) {
    // html 已转义；q 直接做正则（转义）
    const re = new RegExp('(' + this.escapeRegex(q) + ')', 'gi');
    return html.replace(re, '<em>$1</em>');
  },

  bindTheme() {
    const saved = localStorage.getItem('lianyanshe-theme') || 'light';
    this.setTheme(saved);
    
    document.getElementById('theme-toggle').onclick = () => {
      const current = document.documentElement.dataset.theme;
      this.setTheme(current === 'light' ? 'dark' : 'light');
    };
  },
  
  setTheme(theme) {
    if (theme !== 'dark' && theme !== 'light') theme = 'light';
    if (window.Lianyanshe && typeof window.Lianyanshe.setTheme === 'function') {
      window.Lianyanshe.setTheme(theme, true);
    } else {
      document.documentElement.dataset.theme = theme;
      document.documentElement.style.colorScheme = theme;
      localStorage.setItem('lianyanshe-theme', theme);
      document.querySelectorAll('.pb-logo img, img[data-ls-logo]').forEach(function (img) {
        var day = img.getAttribute('data-logo-day') || 'assets/brand/logo-day-sm.png';
        var night = img.getAttribute('data-logo-night') || 'assets/brand/logo-night-sm.png';
        img.src = theme === 'dark' ? night : day;
      });
      try {
        window.dispatchEvent(new CustomEvent('lianyanshe:theme', { detail: { theme: theme } }));
      } catch (e) {}
    }
    const icon = document.getElementById('theme-icon');
    const text = document.getElementById('theme-text');
    if (icon) icon.textContent = theme === 'light' ? '☀' : '☾';
    if (text) text.textContent = theme === 'light' ? '白天' : '夜晚';
  },
  
  // ============ 首页 ============
  renderHome() {
    // 重置 ctx，让 TOC 隐藏
    V6.ctx = { type: null, key: null };
    document.getElementById('floating-toc')?.classList.remove('visible');

    const intro = CONTENT.intro;
    const main = document.getElementById('main-content');
    
    main.innerHTML = `
      <div class="hero">
        <div class="hero-eyebrow">系统化学习路径 · 专为美股期权设计</div>
        <h1><span class="accent-1">美股期权</span>完全指南</h1>
        <h2>Call/Put、<span class="accent-2">Greeks</span>、策略与风控</h2>
        <p class="description">
          68 篇系统课程，10 大模块——从期权基础、定价、希腊字母，<br>
          到仓位管理、止损风控、财报季生存、展期自救，带你系统化掌握美股期权交易。
        </p>
        <div class="hero-buttons">
          <button class="btn-primary" data-go="beginner:01-01">开始学习 →</button>
          <button class="btn-outline" data-go="interactive:position">体验仓位计算器</button>
        </div>
        <div class="hero-stats">
          <div class="hero-stat">
            <div class="hero-stat-value">68</div>
            <div class="hero-stat-label">教程篇数</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-value">10</div>
            <div class="hero-stat-label">系统模块</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-value">5</div>
            <div class="hero-stat-label">互动工具</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-value">3</div>
            <div class="hero-stat-label">重点模块 ⭐</div>
          </div>
        </div>
      </div>
      
      <div class="section-block">
        <div class="section-eyebrow">学习路径</div>
        <h2 class="section-title">3 条学习路径，按你的起点</h2>
        <p class="section-desc">无论你是纯小白、有美股基础的中级玩家，还是想补齐实战短板的老手，都有适合你的走法。</p>
        
        <div class="paths-grid">
          <div class="path-card" data-go="beginner:01-01">
            <div class="path-card-header">
              <span class="path-card-badge">新手主线</span>
              <span class="path-card-difficulty">难度 ★☆☆☆☆</span>
            </div>
            <h3 class="path-card-title">基础稳进</h3>
            <p class="path-card-desc">从零搭建期权底层知识。什么是 Call/Put、怎么读期权链、Greeks 怎么用——用「老李」的故事和真实数字讲透。</p>
            <div class="path-card-chapters">
              <div class="path-chapter-item">模块一：入门筑基（8 篇）</div>
              <div class="path-chapter-item">模块二：定价原理（6 篇）</div>
              <div class="path-chapter-item">模块三：Greeks（7 篇）</div>
            </div>
            <div class="path-card-meta">21 篇 · 约 3 小时读完 · 点此开始 →</div>
          </div>
          
          <div class="path-card" data-go="advanced:m5">
            <div class="path-card-header">
              <span class="path-card-badge level-2">实战主线</span>
              <span class="path-card-difficulty">难度 ★★★☆☆</span>
            </div>
            <h3 class="path-card-title">活下来</h3>
            <p class="path-card-desc">仓位管理、财报季生存、展期自救——散户亏损的三大盲区。先建立「活下来」的能力，再谈赚钱。</p>
            <div class="path-card-chapters">
              <div class="path-chapter-item">模块五：仓位管理 ⭐（7 篇）</div>
              <div class="path-chapter-item">模块七：财报季 ⭐（7 篇）</div>
              <div class="path-chapter-item">模块八：展期自救 ⭐（7 篇）</div>
            </div>
            <div class="path-card-meta">3 大重点模块 · 点此开始 →</div>
          </div>
          
          <div class="path-card" data-go="advanced:m4">
            <div class="path-card-header">
              <span class="path-card-badge level-3">策略主线</span>
              <span class="path-card-difficulty">难度 ★★★★☆</span>
            </div>
            <h3 class="path-card-title">武器库</h3>
            <p class="path-card-desc">12 种策略 + 决策树：单腿、价差、组合，每个都给收益图/Greeks/翻车点。学会按方向×波动率×时间选策略。</p>
            <div class="path-card-chapters">
              <div class="path-chapter-item">模块四：策略大全（12 篇）</div>
              <div class="path-chapter-item">模块六：止损风控（5 篇）</div>
              <div class="path-chapter-item">模块九：交易系统（5 篇）</div>
            </div>
            <div class="path-card-meta">22 篇 · 点此开始 →</div>
          </div>
        </div>
      </div>
      
      <div class="section-block" style="background: var(--bg-secondary); max-width: none; padding-left: 60px; padding-right: 60px;">
        <div style="max-width: 1200px; margin: 0 auto;">
          <div class="section-eyebrow">为什么选这个教程</div>
          <h2 class="section-title">为美股期权学习者而生</h2>
          <p class="section-desc">用「保险」和「定金」的比喻讲透 Call/Put，用「老李」的真实数字贯穿全系列——把复杂的概念拆成最直白的话语。</p>
          
          <div class="reasons-grid">
            <div class="reason-card" data-go="beginner:01-01">
              <div class="num">01</div>
              <h4>全阶段系统化</h4>
              <p>68 篇覆盖入门到进阶，小白可入门、老手能查漏补缺、重点模块（仓位/财报/展期）单独深挖。</p>
              <div class="reason-card-arrow">从模块一开始 →</div>
            </div>
            <div class="reason-card" data-go="interactive:position">
              <div class="num">02</div>
              <h4>5 个互动工具</h4>
              <p>盈亏计算器、希腊字母、策略对比、决策树，外加美股专属的「仓位计算器」——按 1-2% 法则算张数。</p>
              <div class="reason-card-arrow">玩仓位计算器 →</div>
            </div>
            <div class="reason-card" data-go="advanced:m7">
              <div class="num">03</div>
              <h4>财报季生存手册</h4>
              <p>IV Crush、T-1 规则、四象限策略、3 赚 3 亏案例复盘——90% 散户在财报季被收割，这一模块教你活下来。</p>
              <div class="reason-card-arrow">学财报季生存 →</div>
            </div>
            <div class="reason-card" data-go="advanced:m8">
              <div class="num">04</div>
              <h4>被套急救手册</h4>
              <p>Roll 是什么、越 Roll 越深的陷阱、自救决策树——被套后的完整处理流程（止损/展期/对冲/接受）。</p>
              <div class="reason-card-arrow">看自救决策树 →</div>
            </div>
          </div>
        </div>
      </div>
      
      <div class="section-block">
        <div class="section-eyebrow">基础篇</div>
        <h2 class="section-title">从这里开始你的期权之旅</h2>
        <p class="section-desc">21 篇基础内容（模块 1-3），从最基础的概念讲起。标记「必读」的是一定要看的核心模块。</p>
        
        <div class="chapter-list">
          ${Object.keys(CONTENT.beginner).sort().map(n => {
            const ch = CONTENT.beginner[n];
            return `
              <div class="chapter-card" data-go="beginner:${n}">
                <div class="chapter-num">${n}</div>
                <div class="chapter-content">
                  <h3>${ch.title}</h3>
                  <p>${ch.summary}</p>
                  <div class="chapter-key">${ch.hook || ''}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
      
      <div class="section-block" style="background: var(--bg-secondary); max-width: none; padding-left: 60px; padding-right: 60px;">
        <div style="max-width: 1200px; margin: 0 auto;">
          <div class="section-eyebrow">互动学习</div>
          <h2 class="section-title">动手玩，比看书快 10 倍</h2>
          <p class="section-desc">5 个互动工具，把抽象的盈亏曲线、希腊字母、策略对比、仓位计算变成可触摸的视觉体验。</p>
          
          <div class="tools-grid">
            <div class="tool-card" data-tool="payoff">
              <div class="tool-card-num">01</div>
              <h3 class="tool-card-title">盈亏计算器</h3>
              <p class="tool-card-desc">输入参数实时画图，看 Buy/Sell × Call/Put 的钱怎么来、怎么亏。</p>
              <div class="tool-card-tags">
                <span>实时图表</span>
                <span>4 种操作</span>
                <span>美股示例</span>
              </div>
              <button class="tool-card-btn">打开工具 →</button>
            </div>
            
            <div class="tool-card" data-tool="greeks">
              <div class="tool-card-num">02</div>
              <h3 class="tool-card-title">希腊字母</h3>
              <p class="tool-card-desc">拖动滑块看 Delta/Gamma/Theta/Vega 怎么随价格、时间、波动率变化。</p>
              <div class="tool-card-tags">
                <span>4 个 Greeks</span>
                <span>实时数值</span>
                <span>曲线联动</span>
              </div>
              <button class="tool-card-btn">打开工具 →</button>
            </div>
            
            <div class="tool-card" data-tool="strategy">
              <div class="tool-card-num">03</div>
              <h3 class="tool-card-title">策略对比器</h3>
              <p class="tool-card-desc">把持币/备兑/保险/牛市价差四条曲线放一起看，差异一目了然。</p>
              <div class="tool-card-tags">
                <span>4 策略</span>
                <span>同图对比</span>
                <span>7 个滑块</span>
              </div>
              <button class="tool-card-btn">打开工具 →</button>
            </div>
            
            <div class="tool-card" data-tool="decision">
              <div class="tool-card-num">04</div>
              <h3 class="tool-card-title">策略决策树</h3>
              <p class="tool-card-desc">回答几个问题，自动推荐最适合你的策略，附完整操作清单。</p>
              <div class="tool-card-tags">
                <span>6 步问答</span>
                <span>智能推荐</span>
                <span>操作清单</span>
              </div>
              <button class="tool-card-btn">打开工具 →</button>
            </div>

            <div class="tool-card" data-tool="position" style="grid-column: span 2;">
              <div class="tool-card-num">05</div>
              <h3 class="tool-card-title">仓位计算器 ⭐</h3>
              <p class="tool-card-desc">美股期权重点工具。输入账户总值和单笔风险，按 1-2% 法则算出可交易张数，可视化仓位占比，判断是否超红线。</p>
              <div class="tool-card-tags">
                <span>1-2% 法则</span>
                <span>买卖方分别计算</span>
                <span>仓位占比可视化</span>
                <span>红线预警</span>
              </div>
              <button class="tool-card-btn">打开工具 →</button>
            </div>
          </div>
        </div>
      </div>
      
      <div id="home-progress-stats"></div>
      
      <div class="section-block" id="bookmarks-section" style="display:none">
        <div class="section-eyebrow">我的收藏</div>
        <h2 class="section-title">你收藏的章节</h2>
        <p class="section-desc">重要章节一键收藏，方便回看。</p>
        <div class="bookmarks-grid" id="bookmarks-grid"></div>
      </div>
      
      <div class="section-block">
        <div class="section-eyebrow">全览</div>
        <h2 class="section-title">68 篇学习路径图</h2>
        <p class="section-desc">一张图串起基础篇（21 篇）+ 系统教程（47 篇），鼠标悬停查看，点击直达。</p>
        <div class="path-graph" id="path-graph"></div>
      </div>
      
      <div class="footer">
        <p style="font-family: var(--serif); font-size: 16px; color: var(--text-secondary); margin-bottom: 12px;">美股期权完全指南 · Call/Put、Greeks 与风控</p>
        <p>本教程汇总 68 篇原创内容 · 仅供学习参考，不构成投资建议</p>
        <p style="margin-top: 12px; color: var(--accent-put);">⚠ 期权交易有风险，可能导致全部本金损失甚至超过本金。请根据自身风险承受能力独立决策。</p>
      </div>
    `;
    
    // 渲染进度统计
    V6.refreshProgressUI();
    this.renderBookmarks();
    this.renderPathGraph();
  },
  
  renderBookmarks() {
    const grid = document.getElementById('bookmarks-grid');
    const section = document.getElementById('bookmarks-section');
    if (!grid || !section) return;
    const bms = Object.keys(V6.bookmarks);
    if (!bms.length) { section.style.display = 'none'; return; }
    section.style.display = '';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(280px, 1fr))';
    grid.style.gap = '12px';
    grid.innerHTML = bms.map(k => {
      const [type, key] = k.split(':');
      const ch = type === 'beginner' ? CONTENT.beginner[key] : CONTENT.advanced[key];
      if (!ch) return '';
      return `
        <div class="path-card" data-go="${type}:${key}" style="padding: 16px 20px;">
          <div class="path-card-header">
            <span class="path-card-badge">${type === 'beginner' ? '基础' : '系统'} · ${key}</span>
          </div>
          <h3 class="path-card-title" style="font-size: 15px;">${ch.title}</h3>
          <p class="path-card-desc" style="font-size: 12px;">${(ch.hook || ch.summary || '').slice(0, 60)}...</p>
        </div>
      `;
    }).join('');
  },
  
  renderPathGraph() {
    const el = document.getElementById('path-graph');
    if (!el) return;
    
    // 按 10 个模块分行渲染
    const moduleLabels = {
      '01': '一·入门', '02': '二·定价', '03': '三·Greeks',
      '04': '四·策略', '05': '五·仓位⭐', '06': '六·止损',
      '07': '七·财报⭐', '08': '八·展期⭐', '09': '九·系统', '10': '十·工具',
    };
    const bucketOf = (modNum) => (modNum <= 3 ? 'beginner' : 'advanced');
    
    // 收集每个模块的章节
    const allChapters = [
      ...Object.keys(CONTENT.beginner).map(k => ({ type: 'beginner', key: k })),
      ...Object.keys(CONTENT.advanced).map(k => ({ type: 'advanced', key: k })),
    ];
    const byModule = {};
    allChapters.forEach(c => {
      const mod = c.key.split('-')[0];
      if (!byModule[mod]) byModule[mod] = [];
      byModule[mod].push(c);
    });
    
    const moduleNums = Object.keys(byModule).sort();
    const maxCols = Math.max(...moduleNums.map(m => byModule[m].length));
    const colW = 56;
    const labelW = 90;
    const rowH = 50;
    const startY = 40;
    const w = Math.max(900, labelW + maxCols * colW + 40);
    const h = startY + moduleNums.length * rowH + 20;
    
    let nodes = '';
    let edges = '';
    
    moduleNums.forEach((mod, rowIdx) => {
      const y = startY + rowIdx * rowH;
      const chs = byModule[mod];
      const isKey = ['05', '07', '08'].includes(mod); // 重点模块
      const rowColor = isKey ? 'var(--accent-put)' : (bucketOf(parseInt(mod)) === 'beginner' ? 'var(--accent-info)' : 'var(--accent-primary)');
      
      // 模块标签
      nodes += `<text x="20" y="${y + 5}" font-size="11" fill="${rowColor}" font-family="serif" font-weight="600">${moduleLabels[mod] || mod}</text>`;
      
      chs.forEach((c, i) => {
        const x = labelW + i * colW;
        const read = V6.isRead(c.type, c.key);
        const fill = read ? rowColor : 'var(--bg-tertiary)';
        const stroke = read ? rowColor : 'var(--border)';
        const textColor = read ? 'white' : 'var(--text-primary)';
        const chapNum = c.key.split('-')[1];
        nodes += `
          <g class="pg-node" data-go="${c.type}:${c.key}">
            <rect x="${x - 18}" y="${y - 14}" width="36" height="28" rx="5"
              fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
            <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="${textColor}">${chapNum}</text>
          </g>
        `;
        if (i > 0) {
          const prevX = labelW + (i - 1) * colW;
          edges += `<path class="pg-edge" d="M${prevX + 18},${y} L${x - 18},${y}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 2"/>`;
        }
      });
    });
    
    el.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="max-width:100%; height:auto;">
        ${edges}
        ${nodes}
      </svg>
      <div style="margin-top: 12px; font-size: 11px; color: var(--text-muted); display: flex; gap: 16px; flex-wrap: wrap;">
        <span><span style="display:inline-block; width:10px; height:10px; background: var(--bg-tertiary); border:1px solid var(--border); border-radius:2px; vertical-align: middle;"></span> 未读</span>
        <span><span style="display:inline-block; width:10px; height:10px; background: var(--accent-primary); border-radius:2px; vertical-align: middle;"></span> 已读</span>
        <span><span style="display:inline-block; width:10px; height:10px; background: var(--accent-put); border-radius:2px; vertical-align: middle;"></span> 重点模块 ⭐</span>
        <span style="margin-left: auto;">点节点直达章节</span>
      </div>
    `;
    
    // 绑定节点点击
    el.querySelectorAll('.pg-node').forEach(g => {
      g.addEventListener('click', () => {
        const route = this.parseGo(g.dataset.go);
        this.navigate(route);
      });
    });
  },
  
  // ============ 小白教程 ============
  renderBeginner(chapter) {
    const ch = CONTENT && CONTENT.beginner && CONTENT.beginner[chapter];
    if (!ch) {
      const main = document.getElementById('main-content');
      if (main) main.innerHTML = '<div class="content-page" style="padding:48px 24px"><p>章节未找到：' + chapter + '</p><p style="color:var(--text-muted)">请确认 content.js 已从 markdown 正确构建（node build_content.js）。</p></div>';
      return;
    }
    
    const main = document.getElementById('main-content');
    const contentHtml = MarkdownRenderer.render(ch.blocks || []);
    
    // 学习指引 - 指向下一个小白或对应系统章节
    const inlineTool = this.getInlineToolForChapter('beginner', chapter);
    
    main.innerHTML = `
      <div class="content-page">
        <div class="page-eyebrow">基础篇 · ${ch.module || ''} · ${chapter}</div>
        <h1 class="page-title">${ch.title}</h1>
        ${ch.hook ? `<div class="page-hook">${ch.hook}</div>` : ''}
        ${ch.summary ? `<div class="page-summary">${ch.summary}</div>` : ''}
        
        <div class="tutorial-content">
          ${inlineTool}
          ${contentHtml}
        </div>
        
        <div class="section-divider"></div>
        
        <div class="chapter-nav-buttons" id="chapter-nav">
          ${this.renderChapterNav(chapter, 'beginner')}
        </div>

        
        <div style="margin-top: 24px; text-align: center;">
          <button class="rt-btn" id="export-md-btn" style="padding: 8px 18px;">↓ 导出本章节为 Markdown</button>
        </div>
      </div>
    `;
    
    // 通知 V6 + 绑定翻页
    V6.setCtx('beginner', chapter);
    V6.refreshProgress();
    this.bindChapterNavClicks('beginner', chapter);
    document.getElementById('export-md-btn')?.addEventListener('click', () => V6.exportMarkdown());
    if (typeof LessonCharts !== 'undefined') LessonCharts.mount(main);
  },
  
  getInlineToolForChapter(type, key) {
    // key 格式 "MM-NN"，按模块号关联工具
    const modNum = parseInt(key.split('-')[0]);
    let tool = null, desc = '';
    if (type === 'beginner') {
      if (modNum === 1) { tool = 'payoff'; desc = '看完理论？亲手画一下 Call/Put 盈亏图'; }
      else if (modNum === 2) { tool = 'greeks'; desc = '理解定价后，算一下 Greeks'; }
      else if (modNum === 3) { tool = 'greeks'; desc = '动态拖滑块看 Delta/Gamma/Theta/Vega'; }
    } else {
      if (modNum === 4) { tool = 'strategy'; desc = '可视化对比各种策略收益'; }
      else if (modNum === 5) { tool = 'position'; desc = '用 1-2% 法则算一下可交易张数'; }
      else if (modNum === 7) { tool = 'decision'; desc = '财报季策略决策树'; }
      else if (modNum === 9) { tool = 'decision'; desc = '不知道选什么策略？走一遍决策树'; }
    }
    if (!tool) return '';
    const toolNames = { payoff: '盈亏计算器', greeks: '希腊字母计算器', strategy: '策略对比器', decision: '策略决策树', position: '仓位计算器' };
    return `
      <button class="inline-tool-card" data-go="interactive:${tool}">
        <div class="it-icon">▸</div>
        <div class="it-body">
          <div class="it-title">${toolNames[tool]}</div>
          <div class="it-desc">${desc}</div>
        </div>
        <div class="it-arrow">→</div>
      </button>
    `;
  },
  

  bindChapterNavClicks(type, key) {
    document.querySelectorAll('.chapter-nav-btn[data-go]').forEach(btn => {
      btn.addEventListener('click', () => {
        const route = this.parseGo(btn.dataset.go);
        this.navigate(route);
      });
    });
  },
  
  renderSection(s, idx) {
    let html = `<div class="tutorial-section">`;
    html += `<h2>${s.heading}</h2>`;
    
    if (s.body) {
      let text = s.body;
      text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
      text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      text = this.renderMarkdownTable(text);
      
      const lines = text.split('\n');
      let result = [];
      let inList = false;
      let listType = 'ul';
      
      for (let line of lines) {
        const trimmed = line.trim();
        if (/^\d+\.\s/.test(trimmed)) {
          if (inList && listType !== 'ol') { result.push('</ul>'); inList = false; }
          if (!inList) { result.push('<ol>'); inList = true; listType = 'ol'; }
          result.push('<li>' + trimmed.replace(/^\d+\.\s/, '') + '</li>');
        } else if (/^[-*]\s/.test(trimmed)) {
          if (inList && listType !== 'ul') { result.push('</ol>'); inList = false; }
          if (!inList) { result.push('<ul>'); inList = true; listType = 'ul'; }
          result.push('<li>' + trimmed.replace(/^[-*]\s/, '') + '</li>');
        } else {
          if (inList) { result.push(listType === 'ul' ? '</ul>' : '</ol>'); inList = false; }
          if (trimmed === '') result.push('</p><p>');
          else result.push(trimmed);
        }
      }
      if (inList) result.push(listType === 'ul' ? '</ul>' : '</ol>');
      
      const formatted = result.join('\n').replace(/\n/g, '<br>');
      html += `<p>${formatted}</p>`;
    }
    
    if (s.highlight) {
      html += `<div class="highlight-box">${s.highlight.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')}</div>`;
    }
    
    if (s.comparison) {
      html += `<table class="data-table">
        <thead><tr><th>项目</th><th>现货</th><th>期货</th><th>期权（买方）</th></tr></thead>
        <tbody>${s.comparison.map(row => `
          <tr><td>${row.item}</td><td>${row.spot}</td><td>${row.futures}</td><td>${row.option}</td></tr>
        `).join('')}</tbody>
      </table>`;
    }
    
    if (s.table) {
      const headers = Object.keys(s.table[0]);
      html += `<table class="data-table">
        <thead><tr>${headers.map(h => `<th>${this.toTitleCase(h)}</th>`).join('')}</tr></thead>
        <tbody>${s.table.map(row => `
          <tr>${headers.map(h => `<td>${row[h]}</td>`).join('')}</tr>
        `).join('')}</tbody>
      </table>`;
    }
    
    if (s.reasons) {
      html += `<div class="reasons-grid">
        ${s.reasons.map((r, i) => `
          <div class="reason-card">
            <div class="num">${String(i + 1).padStart(2, '0')}</div>
            <h4>${r.title}</h4>
            <p>${r.body}</p>
          </div>
        `).join('')}
      </div>`;
    }
    
    if (s.checklist) {
      html += `<div class="checklist">${s.checklist.map(item => `<div class="checklist-item">${item}</div>`).join('')}</div>`;
    }
    
    if (s.rules) {
      html += `<div class="rules-grid">
        ${s.rules.map(r => `
          <div class="rule-card">
            <div class="num">铁律 ${r.num}</div>
            <h4>${r.title}</h4>
            <p>${r.detail}</p>
          </div>
        `).join('')}
      </div>`;
    }
    
    if (s.errors) {
      html += `<div class="rules-grid">
        ${s.errors.map((e, i) => `
          <div class="rule-card" style="border-left-color: var(--accent-put);">
            <div class="num" style="color: var(--accent-put);">错误 ${i + 1}</div>
            <h4>${e.title}</h4>
            <p>✓ ${e.fix}</p>
          </div>
        `).join('')}
      </div>`;
    }
    
    html += `</div>`;
    return html;
  },
  
  renderMarkdownTable(text) {
    const lines = text.split('\n');
    let result = [];
    let i = 0;
    
    while (i < lines.length) {
      const line = lines[i].trim();
      if (/^\|.+\|$/.test(line) && i + 1 < lines.length && /^\|[\s\-:|]+\|$/.test(lines[i + 1].trim())) {
        const headers = line.split('|').slice(1, -1).map(c => c.trim());
        i += 2;
        let rows = [];
        while (i < lines.length && /^\|.+\|$/.test(lines[i].trim())) {
          rows.push(lines[i].split('|').slice(1, -1).map(c => c.trim()));
          i++;
        }
        let tableHtml = '<table class="data-table"><thead><tr>';
        headers.forEach(h => tableHtml += `<th>${h}</th>`);
        tableHtml += '</tr></thead><tbody>';
        rows.forEach(row => {
          tableHtml += '<tr>';
          row.forEach(cell => tableHtml += `<td>${cell}</td>`);
          tableHtml += '</tr>';
        });
        tableHtml += '</tbody></table>';
        result.push(tableHtml);
      } else {
        result.push(lines[i]);
        i++;
      }
    }
    return result.join('\n');
  },
  
  renderChapterNav(current, type) {
    const keys = type === 'beginner'
      ? Object.keys(CONTENT.beginner).sort()
      : Object.keys(CONTENT.advanced).sort();
    const idx = keys.indexOf(current);
    const prev = idx > 0 ? keys[idx - 1] : null;
    const next = idx < keys.length - 1 ? keys[idx + 1] : null;
    
    const card = (k, dir) => {
      if (!k) return '<div class="chapter-nav-btn empty"></div>';
      const ch = type === 'beginner' ? CONTENT.beginner[k] : CONTENT.advanced[k];
      const dirLabel = dir === 'prev' ? '← 上一篇' : '下一篇 →';
      return `
        <button class="chapter-nav-btn ${dir}" data-go="${type}:${k}">
          <div class="nav-direction">${dirLabel}</div>
          <div class="nav-title">${ch.title}</div>
          <div class="nav-chapter-num">${k}</div>
        </button>
      `;
    };
    return card(prev, 'prev') + card(next, 'next');
  },
  
  // ============ 互动工具 ============
  renderInteractive(tool) {
    const main = document.getElementById('main-content');
    
    const titles = {
      payoff: '盈亏计算器',
      greeks: '希腊字母可视化',
      strategy: '策略对比器',
      decision: '策略决策树',
      position: '仓位计算器',
    };
    
    const subtitles = {
      payoff: '输入参数实时看到期权到期时的盈亏图，理解 4 种基本操作的钱怎么来、怎么亏。',
      greeks: '拖动滑块，看 Delta / Gamma / Theta / Vega 怎么随价格、时间、波动率变化。',
      strategy: '把"持币"、"备兑"、"保险"、"牛市价差"四条曲线放在一起看，差异一目了然。',
      decision: '回答几个问题，自动推荐最适合你的策略，附完整操作清单。',
      position: '输入账户和单笔风险，按 1-2% 法则算出可交易张数，可视化仓位占比。',
    };
    
    main.innerHTML = `
      <div class="content-page">
        <div class="page-eyebrow">互动工具</div>
        <h1 class="page-title">${titles[tool]}</h1>
        <div class="page-hook">${subtitles[tool]}</div>
        
        <div class="interactive-card">
          <div id="${tool}-chart" data-params='${JSON.stringify(this.getDefaultParams(tool))}'></div>
        </div>
      </div>
    `;
    
    setTimeout(() => {
      const elem = document.getElementById(`${tool}-chart`);
      if (tool === 'payoff') payoffChart(elem.id);
      else if (tool === 'greeks') greeksChart(elem.id);
      else if (tool === 'strategy') strategyCompare(elem.id);
      else if (tool === 'decision') decisionTree(elem.id);
      else if (tool === 'position') positionCalc(elem.id);
    }, 50);
  },
  
  getDefaultParams(tool) {
    if (tool === 'payoff') return { spot: 200, strike: 210, premium: 3, type: 'call', position: 'buy' };
    if (tool === 'greeks') return { spot: 200, strike: 200, days: 30, iv: 30, type: 'call' };
    if (tool === 'strategy') return {
      spot: 200, strike: 200, premium: 3,
      protectedStrike: 190, protectedPremium: 2,
      highStrike: 210, highPremium: 1.5,
    };
    if (tool === 'position') return { account: 50000, riskPct: 2, perCost: 300 };
    return {};
  },
  
  // ============ 系统教程列表 ============
  renderAdvanced(group) {
    const main = document.getElementById('main-content');
    
    const groupInfo = {
      'm4': { title: '模块四 · 交易策略大全', desc: '12 种策略：单腿、价差、组合，每个都给收益图/Greeks/翻车点' },
      'm5': { title: '模块五 · 仓位管理系统 ⭐', desc: '散户亏损第一杀手：1-2% 法则、总仓位红线、风险预算' },
      'm6': { title: '模块六 · 止损与风控心法', desc: '四种止损法、卖方无限风险、不止损的数学必然' },
      'm7': { title: '模块七 · 财报季交易生存指南 ⭐', desc: 'IV Crush、赌博陷阱、四象限策略、T-1 规则' },
      'm8': { title: '模块八 · 展期与自救技巧 ⭐', desc: '被套急救手册：Roll、成本陷阱、自救决策树' },
      'm9': { title: '模块九 · 交易系统与心法', desc: '标的池/策略库/信号/复盘、概率思维、情绪管理' },
      'm10': { title: '模块十 · 工具、税务与进阶资源', desc: 'IV Rank 工具、券商对比、Section 1256、书单' },
    };
    
    const info = groupInfo[group] || { title: '系统教程', desc: '' };
    // 取该模块所有章节（key 前缀 = 模块号，补零两位）
    const modPrefix = group.replace('m', '').padStart(2, '0');
    let chapters = Object.keys(CONTENT.advanced).filter(k => k.startsWith(modPrefix + '-')).sort();
    
    main.innerHTML = `
      <div class="content-page">
        <div class="page-eyebrow">系统教程</div>
        <h1 class="page-title">${info.title}</h1>
        <div class="page-hook">${info.desc}</div>
        
        <div class="chapter-list">
          ${chapters.map(n => {
            const ch = CONTENT.advanced[n];
            return `
              <div class="chapter-card" data-go="advanced:${n}">
                <div class="chapter-num">${n}</div>
                <div class="chapter-content">
                  <h3>${ch.title}</h3>
                  <p>${ch.summary || ''}</p>
                  <div class="chapter-key">${ch.hook || ''}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        
        <div class="highlight-box info" style="margin-top: 32px;">
          <strong>💡 完整内容：</strong>点击任意章节卡片即可查看完整内容。所有 24 章都已渲染为网页版，包含图表、公式、代码示例。
        </div>
      </div>
    `;
  },

  // ============ 系统教程：章节详情 ============
  renderAdvancedDetail(chapterNum) {
    const ch = CONTENT && CONTENT.advanced && CONTENT.advanced[chapterNum];
    if (!ch) {
      const main = document.getElementById('main-content');
      if (main) main.innerHTML = '<div class="content-page" style="padding:48px 24px"><p>章节未找到：' + chapterNum + '</p></div>';
      return;
    }

    const main = document.getElementById('main-content');
    const contentHtml = MarkdownRenderer.render(ch.blocks || []);

    const inlineTool = this.getInlineToolForChapter('advanced', chapterNum);
    const chapterNav = this.renderChapterNav(chapterNum, 'advanced');

    main.innerHTML = `
      <div class="content-page">
        <div class="breadcrumb-mini" style="margin-bottom: 16px;">
          <a href="#/home" data-go="home">概览</a> / <span style="color:var(--text-secondary)">系统教程</span> / ${ch.module || ''} / ${chapterNum}
        </div>
        <div class="page-eyebrow">系统教程 · ${ch.module || ''} · ${chapterNum} · 完整内容</div>
        <h1 class="page-title">${ch.title}</h1>
        ${ch.hook ? `<div class="page-hook">${ch.hook}</div>` : ''}

        <div class="tutorial-content">
          ${inlineTool}
          ${contentHtml}
        </div>

        <div class="section-divider"></div>

        <div class="chapter-nav-buttons" id="chapter-nav">
          ${chapterNav}
        </div>


        <div style="margin-top: 24px; text-align: center;">
          <button class="rt-btn" id="export-md-btn" style="padding: 8px 18px;">↓ 导出本章节为 Markdown</button>
        </div>
      </div>
    `;

    // 通知 V6 + 绑定翻页
    V6.setCtx('advanced', chapterNum);
    V6.refreshProgress();
    this.bindChapterNavClicks('advanced', chapterNum);
    document.getElementById('export-md-btn')?.addEventListener('click', () => V6.exportMarkdown());
    if (typeof LessonCharts !== 'undefined') LessonCharts.mount(main);
  },

  // ============ 术语表 ============
  renderGlossary() {
    const g = CONTENT.glossary;
    const main = document.getElementById('main-content');
    
    // 隐藏 toc（术语页比较短）
    V6.ctx = { type: null, key: null };
    document.getElementById('floating-toc')?.classList.remove('visible');
    
    main.innerHTML = `
      <div class="content-page">
        <div class="page-eyebrow">附录</div>
        <h1 class="page-title">${g.title || '期权常用术语'}</h1>
        ${g.desc ? `<div class="page-hook">${g.desc}</div>` : ''}
        
        <div class="tutorial-content" id="glossary-content">
          ${MarkdownRenderer.render(g.blocks || [])}
        </div>
      </div>
    `;
    
    // 给术语表里的关键词加跳转链接
    this.linkifyGlossary();
  },
  
  linkifyGlossary() {
    // 找到所有 h3/h4 (term) 后面的第一个 p (definition)
    // 给定义中的关键词加跳转链接
    const content = document.getElementById('glossary-content');
    if (!content) return;
    
    // 关键术语 → 跳转目标（美股教程的 key）
    const termLinks = {
      'Delta': 'beginner:03-01',
      'Gamma': 'beginner:03-02',
      'Theta': 'beginner:03-03',
      'Vega': 'beginner:03-04',
      'Rho': 'beginner:03-05',
      'Call': 'beginner:01-01',
      'Put': 'beginner:01-01',
      '行权价': 'beginner:01-02',
      '到期日': 'beginner:01-02',
      '权利金': 'beginner:01-02',
      '时间价值': 'beginner:01-04',
      '内在价值': 'beginner:01-04',
      'Black-Scholes': 'beginner:02-06',
      '隐含波动率': 'beginner:02-03',
      'IV': 'beginner:02-03',
      'IV Crush': 'advanced:07-01',
      'Covered Call': 'advanced:04-03',
      'Cash-Secured Put': 'advanced:04-02',
      'Iron Condor': 'advanced:04-08',
      'Collar': 'advanced:04-10',
      'Straddle': 'advanced:04-07',
      'Roll': 'advanced:08-01',
      'Gamma Squeeze': 'beginner:03-02',
      'Section 1256': 'advanced:10-03',
      'Wash Sale': 'advanced:10-03',
    };
    
    Object.entries(termLinks).forEach(([term, target]) => {
      const re = new RegExp(`\\b${term}\\b`, 'g');
      // 只在 p/li 标签里改，避免在标题/链接里改
      content.querySelectorAll('p, li').forEach(el => {
        if (el.querySelector('a.glossary-jump')) return; // 已有链接
        const html = el.innerHTML;
        if (re.test(html)) {
          el.innerHTML = html.replace(re, `<a href="#${target.replace(':','-')}" class="glossary-jump" style="color: var(--accent-primary); border-bottom: 1px dotted var(--accent-primary); text-decoration: none;" data-go="${target}">${term}</a>`);
        }
      });
    });
    
    // 绑定点击
    content.querySelectorAll('a.glossary-jump').forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const route = this.parseGo(a.dataset.go);
        this.navigate(route);
      });
    });
  },
  
  // ============ 学习资源 ============
  renderResources() {
    const r = CONTENT.resources;
    const main = document.getElementById('main-content');
    
    V6.ctx = { type: null, key: null };
    document.getElementById('floating-toc')?.classList.remove('visible');
    
    main.innerHTML = `
      <div class="content-page">
        <div class="page-eyebrow">附录</div>
        <h1 class="page-title">${r.title || '推荐学习资源'}</h1>
        ${r.summary ? `<div class="page-summary">${r.summary}</div>` : ''}
        
        <div class="resource-categories" id="resource-cats">
          <button class="resource-cat active" data-cat="all">全部</button>
          <button class="resource-cat" data-cat="book">📚 书籍</button>
          <button class="resource-cat" data-cat="video">🎬 视频</button>
          <button class="resource-cat" data-cat="platform">🏛 平台</button>
          <button class="resource-cat" data-cat="tool">🛠 工具</button>
          <button class="resource-cat" data-cat="community">💬 社区</button>
          <button class="resource-cat" data-cat="other">📦 其他</button>
        </div>
        
        <div class="tutorial-content" id="resources-content">
          ${MarkdownRenderer.render(r.blocks || [])}
        </div>
      </div>
    `;
    
    // 给所有外链加 target="_blank"
    const content = document.getElementById('resources-content');
    content?.querySelectorAll('a[href^="http"]').forEach(a => {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      a.classList.add('resource-link');
    });
    
    // 分类筛选（按 markdown 的章节标题）
    this.bindResourceFilter();
  },
  
  bindResourceFilter() {
    const content = document.getElementById('resources-content');
    if (!content) return;
    // 找到所有 h3 (分类标题) 及其后的兄弟节点
    const sections = [];
    let current = null;
    Array.from(content.children).forEach(el => {
      if (el.tagName === 'H3' || el.tagName === 'H2') {
        if (current) sections.push(current);
        current = { heading: el, body: [] };
        // 推断分类
        const txt = el.textContent || '';
        if (/书|书籍|读本|阅读/.test(txt)) current.cat = 'book';
        else if (/视频|课程|YouTube|B 站|教程/.test(txt)) current.cat = 'video';
        else if (/平台|交易所|网站/.test(txt)) current.cat = 'platform';
        else if (/工具|计算|分析/.test(txt)) current.cat = 'tool';
        else if (/社区|论坛|Telegram|Discord|推特|Twitter/.test(txt)) current.cat = 'community';
        else current.cat = 'other';
      } else if (current) {
        current.body.push(el);
      }
    });
    if (current) sections.push(current);

    // 隐藏「其他」按钮（若无 other 分组）
    const otherBtn = document.querySelector('#resource-cats .resource-cat[data-cat="other"]');
    if (otherBtn && !sections.some(s => s.cat === 'other')) otherBtn.style.display = 'none';

    // 顶部插入空态提示节点
    let emptyHint = content.querySelector('.resource-empty');
    if (!emptyHint) {
      emptyHint = document.createElement('div');
      emptyHint.className = 'resource-empty highlight-box info';
      emptyHint.style.display = 'none';
      emptyHint.textContent = '该分类暂无资源';
      content.insertBefore(emptyHint, content.firstChild);
    }

    // 顶部分类按钮绑定
    document.querySelectorAll('#resource-cats .resource-cat').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.cat;
        document.querySelectorAll('#resource-cats .resource-cat').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        let visibleCount = 0;
        sections.forEach(s => {
          const show = cat === 'all' || s.cat === cat;
          s.heading.style.display = show ? '' : 'none';
          s.body.forEach(el => el.style.display = show ? '' : 'none');
          if (show) visibleCount++;
        });
        emptyHint.style.display = visibleCount === 0 ? '' : 'none';
      });
    });
  },
  
  toTitleCase(s) {
    const map = {
      'operation': '操作', 'direction': '赚钱方向', 'max_profit': '最大收益',
      'max_loss': '最大亏损', 'for_who': '适合谁', 'strategy': '策略',
      'holding': '需要持有 BTC？', 'cashflow': '花钱/收钱', 'difficulty': '难度',
    };
    return map[s] || s;
  },
};

function showAdvancedDetail(chapterNum) {
  // 兼容旧调用入口（onclick=...）；统一走路由中枢
  App.navigate({ page: 'advanced', key: chapterNum });
}

document.addEventListener('DOMContentLoaded', () => {
  App.init();
  // 若 init 走 renderHome（无初始 hash），手动同步首页 nav active
  if (App.currentPage === 'home') {
    document.querySelector('[data-page=home]')?.classList.add('active');
  }
  initV6();
});

// ============ V6: 渐进式增强 ============
// 阅读进度条 · 浮动大纲 · 翻页 · 进度标记 · 字号 · 笔记 · 收藏 · 快捷键 · 路径图 · 资源筛选 · 搜索高亮 · 导出 · PWA
const V6 = {
  // 全局状态
  progress: JSON.parse(localStorage.getItem('v6.progress') || '{}'),
  notes: JSON.parse(localStorage.getItem('v6.notes') || '{}'),
  bookmarks: JSON.parse(localStorage.getItem('v6.bookmarks') || '{}'),
  fontStep: parseInt(localStorage.getItem('v6.font') || '0'),
  lastG: 0,  // g+s / g+h 序列按键
  
  // 当前页 context（用于快捷键 / 收藏 / 进度）
  ctx: { type: null, key: null },
  
  save() {
    localStorage.setItem('v6.progress', JSON.stringify(this.progress));
    localStorage.setItem('v6.notes', JSON.stringify(this.notes));
    localStorage.setItem('v6.bookmarks', JSON.stringify(this.bookmarks));
    localStorage.setItem('v6.font', String(this.fontStep));
  },
  
  chapterKey(type, key) { return `${type}:${key}`; },
  
  isRead(type, key) { return !!this.progress[this.chapterKey(type, key)]; },
  isBookmarked(type, key) { return !!this.bookmarks[this.chapterKey(type, key)]; },
  toggleRead(type, key) {
    const k = this.chapterKey(type, key);
    this.progress[k] = !this.progress[k];
    if (!this.progress[k]) delete this.progress[k];
    this.save();
    this.showToast(this.progress[k] ? '已标记为已读' : '已取消已读');
    this.refreshProgressUI();
  },
  toggleBookmark(type, key) {
    const k = this.chapterKey(type, key);
    this.bookmarks[k] = !this.bookmarks[k];
    if (!this.bookmarks[k]) delete this.bookmarks[k];
    this.save();
    this.showToast(this.bookmarks[k] ? '已加入收藏' : '已取消收藏');
    this.refreshBookmarkUI();
  },
  
  showToast(msg, duration = 1800) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), duration);
  },
  
  setCtx(type, key) {
    this.ctx = { type, key };
    // 渲染浮动目录
    this.renderTOC();
    // 渲染进度/收藏按钮
    this.renderProgressBadge();
    this.renderBookmark();
    this.renderNotes();
    // 渲染翻页
    this.renderChapterNav();
  },
  
  // ---- 进度条 ----
  bindProgressBar() {
    const main = document.getElementById('main-content');
    const bar = document.getElementById('read-progress');
    const update = () => {
      if (!main || !bar) return;
      const total = main.scrollHeight - main.clientHeight;
      if (total <= 0) { bar.style.width = '0%'; return; }
      const pct = Math.min(100, (main.scrollTop / total) * 100);
      bar.style.width = pct + '%';
      // 滚到底自动标记已读
      if (pct > 92 && this.ctx.type && this.ctx.key) {
        const k = this.chapterKey(this.ctx.type, this.ctx.key);
        if (!this.progress[k]) {
          this.progress[k] = true;
          this.save();
          this.refreshProgressUI();
        }
      }
    };
    main.addEventListener('scroll', update, { passive: true });
    this._progressUpdate = update;
  },
  refreshProgress() { this._progressUpdate && this._progressUpdate(); },
  
  // ---- 浮动目录 + scroll spy ----
  _tocScrollHandler: null,
  
  renderTOC() {
    const toc = document.getElementById('floating-toc');
    const list = document.getElementById('toc-list');
    if (!toc || !list) return;
    
    // 移除旧的 scroll handler，避免累积
    const main = document.getElementById('main-content');
    if (this._tocScrollHandler && main) {
      main.removeEventListener('scroll', this._tocScrollHandler);
      this._tocScrollHandler = null;
    }
    
    if (!this.ctx.type || (this.ctx.type !== 'beginner' && this.ctx.type !== 'advanced')) {
      toc.classList.remove('visible');
      list.innerHTML = '';
      return;
    }
    
    const ch = this.getCurrentChapter();
    if (!ch || !ch.blocks) { toc.classList.remove('visible'); return; }
    
    // 收集 ch.blocks 中所有 h2/h3 的 idx 和文本
    const items = [];
    ch.blocks.forEach((b, i) => {
      if (b.type === 'h2' || b.type === 'h3') {
        items.push({ level: b.type === 'h2' ? 2 : 3, text: b.text, idx: i });
      }
    });
    
    if (items.length < 2) { toc.classList.remove('visible'); return; }
    
    // 给 DOM 中实际渲染的 h2/h3 元素分配 id
    // 注意：h1 被渲染为 h2.md-h1，要排除；只匹配真正的章节标题
    const content = document.querySelector('.tutorial-content');
    if (!content) { toc.classList.remove('visible'); return; }
    const domHeadings = Array.from(content.querySelectorAll('h2:not(.md-h1), h3'));
    
    // domHeadings 和 items 应该一一对应（都是按文档顺序的 h2/h3）
    // 如果数量不一致（理论不应该），取较小的
    const pairs = Math.min(domHeadings.length, items.length);
    const idMap = []; // [{ el, id }]
    for (let i = 0; i < pairs; i++) {
      const elId = `md-${this.ctx.type}-${this.ctx.key}-${items[i].idx}`;
      domHeadings[i].id = elId;
      idMap.push({ el: domHeadings[i], id: elId, text: items[i].text, level: items[i].level });
    }
    
    // 渲染 TOC 列表
    list.innerHTML = idMap.map(it => 
      `<li><a href="#${it.id}" class="toc-h${it.level}" data-toc-id="${it.id}">${it.text}</a></li>`
    ).join('');
    
    const links = list.querySelectorAll('a');
    
    // 点击 TOC 链接 → 平滑滚动到目标
    links.forEach(a => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const target = document.getElementById(a.dataset.tocId);
        if (!target || !main) return;
        // 用 getBoundingClientRect 计算精确偏移（相对于滚动容器）
        const mainRect = main.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const offset = targetRect.top - mainRect.top + main.scrollTop - 20;
        main.scrollTo({ top: offset, behavior: 'smooth' });
        // 手动设置 active（滚动事件可能延迟）
        links.forEach(l => l.classList.toggle('active', l === a));
      });
    });
    
    // scroll spy：滚动时高亮当前章节
    const update = () => {
      if (!main) return;
      const mainRect = main.getBoundingClientRect();
      const triggerY = mainRect.top + 100; // 距离顶部 100px 作为触发线
      let activeId = null;
      for (const it of idMap) {
        const rect = it.el.getBoundingClientRect();
        if (rect.top <= triggerY) activeId = it.id;
        else break;
      }
      links.forEach(a => a.classList.toggle('active', a.dataset.tocId === activeId));
    };
    
    this._tocScrollHandler = update;
    main.addEventListener('scroll', update, { passive: true });
    update();
    
    // 若用户手动收起过 TOC，切页时仍按手动隐藏；否则自动显示
    if (!this._tocManuallyHidden) toc.classList.add('visible');
  },
  
  // ---- 进度标记按钮 ----
  renderProgressBadge() {
    if (!this.ctx.type || (this.ctx.type !== 'beginner' && this.ctx.type !== 'advanced')) return;
    const isRead = this.isRead(this.ctx.type, this.ctx.key);
    const target = document.querySelector('.page-eyebrow');
    if (!target) return;
    let badge = document.getElementById('progress-badge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'progress-badge';
      badge.className = 'chapter-progress';
      target.parentNode.insertBefore(badge, target.nextSibling);
      badge.addEventListener('click', () => this.toggleRead(this.ctx.type, this.ctx.key));
    }
    badge.className = 'chapter-progress' + (isRead ? ' read' : '');
    badge.innerHTML = `<span class="check">${isRead ? '✓' : ''}</span><span>${isRead ? '已读完' : '标记为已读'}</span>`;
  },
  
  // ---- 收藏 ----
  renderBookmark() {
    if (!this.ctx.type || (this.ctx.type !== 'beginner' && this.ctx.type !== 'advanced')) return;
    const target = document.getElementById('progress-badge');
    if (!target) return;
    let bm = document.getElementById('bookmark-toggle');
    if (!bm) {
      bm = document.createElement('div');
      bm.id = 'bookmark-toggle';
      bm.className = 'bookmark-toggle';
      target.parentNode.insertBefore(bm, target.nextSibling);
      bm.addEventListener('click', () => this.toggleBookmark(this.ctx.type, this.ctx.key));
    }
    const on = this.isBookmarked(this.ctx.type, this.ctx.key);
    bm.className = 'bookmark-toggle' + (on ? ' bookmarked' : '');
    bm.innerHTML = `<span class="star">${on ? '★' : '☆'}</span><span>${on ? '已收藏' : '收藏'}</span>`;
  },
  
  // ---- 笔记 ----
  renderNotes() {
    if (!this.ctx.type || (this.ctx.type !== 'beginner' && this.ctx.type !== 'advanced')) return;
    const main = document.querySelector('.tutorial-content');
    if (!main) return;
    
    let panel = document.getElementById('notes-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'notes-panel';
      panel.className = 'notes-panel';
      panel.innerHTML = `
        <div class="notes-panel-title">
          <span>📝 我的笔记</span>
          <span class="notes-count" id="notes-count">0 字</span>
        </div>
        <textarea id="notes-textarea" placeholder="记录你的学习心得、疑问、关键点... 自动保存到本地"></textarea>
        <div class="notes-status">本地保存 · 不会上传 · 清除浏览器数据会丢失</div>
      `;
      main.parentNode.insertBefore(panel, main.nextSibling);
      
      const ta = panel.querySelector('#notes-textarea');
      ta.addEventListener('input', () => {
        const k = this.chapterKey(this.ctx.type, this.ctx.key);
        if (ta.value.trim()) this.notes[k] = ta.value;
        else delete this.notes[k];
        this.save();
        panel.querySelector('#notes-count').textContent = `${ta.value.length} 字`;
      });
    }
    const k = this.chapterKey(this.ctx.type, this.ctx.key);
    const ta = panel.querySelector('#notes-textarea');
    ta.value = this.notes[k] || '';
    panel.querySelector('#notes-count').textContent = `${ta.value.length} 字`;
  },
  
  // ---- 翻页按钮 ----
  renderChapterNav() {
    if (!this.ctx.type || (this.ctx.type !== 'beginner' && this.ctx.type !== 'advanced')) return;
    const main = document.querySelector('.chapter-nav-buttons');
    if (!main) return;
    // 已在 HTML 中渲染好，此处只更新 active 态
  },
  
  // ---- 首页进度统计 ----
  refreshProgressUI() {
    const stats = this.computeStats();
    const el = document.getElementById('home-progress-stats');
    if (el) {
      el.innerHTML = `
        <div class="home-progress">
          <div class="home-progress-label">
            <span>学习进度</span>
            <strong>${stats.read} / ${stats.total}</strong>
          </div>
          <div class="progress-bar-track">
            <div class="progress-bar-fill" style="width: ${stats.pct}%"></div>
          </div>
          <div style="margin-top: 6px; font-size: 11px; color: var(--text-muted);">
            已读 ${stats.read} 章 · 收藏 ${stats.bm} 章 · 笔记 ${stats.notes} 篇
          </div>
        </div>
      `;
    }
    // 刷新章节列表的已读标记
    document.querySelectorAll('.chapter-card').forEach(card => {
      const n = card.querySelector('.chapter-num')?.textContent;
      if (!n) return;
      const k = `advanced:${n}`;
      card.classList.toggle('is-read', !!this.progress[k]);
    });
  },
  
  refreshBookmarkUI() {
    if (this.ctx.type && (this.ctx.type === 'beginner' || this.ctx.type === 'advanced')) {
      this.renderBookmark();
    }
    this.renderBookmarkDropdown();
  },
  
  // 顶栏收藏下拉浮层
  renderBookmarkDropdown() {
    const list = document.getElementById('bd-list');
    const empty = document.getElementById('bd-empty');
    const count = document.getElementById('bm-count');
    if (!list || !empty) return;
    const bms = Object.keys(this.bookmarks).sort();
    if (count) {
      if (bms.length > 0) { count.textContent = bms.length; count.hidden = false; }
      else { count.hidden = true; }
    }
    if (!bms.length) { list.innerHTML = ''; empty.hidden = false; return; }
    empty.hidden = true;
    list.innerHTML = bms.map(k => {
      const [type, key] = k.split(':');
      const ch = type === 'beginner' ? CONTENT.beginner[key] : CONTENT.advanced[key];
      if (!ch) return '';
      const badge = type === 'beginner' ? `基础 · ${key}` : `系统 · ${key}`;
      const desc = (ch.hook || ch.summary || '').slice(0, 50);
      return `<div class="bd-item" data-go="${type}:${key}">
        <div class="bd-item-badge">${badge}</div>
        <div class="bd-item-title">${ch.title}</div>
        <div class="bd-item-desc">${desc}${desc.length >= 50 ? '…' : ''}</div>
      </div>`;
    }).join('');
  },
  
  toggleBookmarkDropdown(force) {
    const dd = document.getElementById('bookmark-dropdown');
    if (!dd) return;
    const show = force !== undefined ? force : dd.hidden;
    dd.hidden = !show;
  },
  
  computeStats() {
    const total = Object.keys(CONTENT.beginner).length + Object.keys(CONTENT.advanced).length;
    const read = Object.keys(this.progress).length;
    const bm = Object.keys(this.bookmarks).length;
    const notes = Object.keys(this.notes).length;
    return { total, read, bm, notes, pct: total ? Math.round(read / total * 100) : 0 };
  },
  
  getCurrentChapter() {
    if (this.ctx.type === 'beginner') return CONTENT.beginner[this.ctx.key];
    if (this.ctx.type === 'advanced') return CONTENT.advanced[this.ctx.key];
    return null;
  },
  
  // ---- 字号 / 行距 ----
  applyFont() {
    const k = String(this.fontStep);
    document.body.dataset.font = k;
  },
  bumpFont(delta) {
    this.fontStep = Math.max(-2, Math.min(3, this.fontStep + delta));
    this.save();
    this.applyFont();
    this.showToast(`字号: ${this.fontStep === 0 ? '默认' : (this.fontStep > 0 ? '+' : '') + this.fontStep}`);
  },
  resetFont() {
    this.fontStep = 0;
    this.save();
    this.applyFont();
    this.showToast('字号已重置');
  },
  
  // ---- 快捷键 ----
  bindKeys() {
    let pendingG = 0;
    document.addEventListener('keydown', (e) => {
      // 输入框里不响应
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      
      // g+s / g+h 序列
      if (e.key === 'g' && !e.metaKey && !e.ctrlKey) {
        pendingG = Date.now();
        return;
      }
      if (pendingG && Date.now() - pendingG < 800) {
        if (e.key === 's') { e.preventDefault(); document.getElementById('search-input')?.focus(); pendingG = 0; return; }
        if (e.key === 'h') { e.preventDefault(); document.querySelector('[data-page=home]')?.click(); pendingG = 0; return; }
      }
      pendingG = 0;
      
      if (e.key === '?') { e.preventDefault(); this.toggleKbdHint(); return; }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); document.getElementById('theme-toggle')?.click(); return; }
      if (e.key === '/') { e.preventDefault(); document.getElementById('search-input')?.focus(); return; }
      if (e.key === 'm' || e.key === 'M') { e.preventDefault(); this.toggleSidebar(); return; }
      if (e.key === 'b' || e.key === 'B') { e.preventDefault(); this.renderBookmarkDropdown(); this.toggleBookmarkDropdown(); return; }
      if (e.key === 'Escape') {
        document.activeElement?.blur();
        document.getElementById('kbd-hint')?.setAttribute('hidden', '');
        document.getElementById('bookmark-dropdown')?.setAttribute('hidden', '');
        this.closeSidebar();
        return;
      }
      
      // 字号快捷键
      if (e.shiftKey && (e.key === '+' || e.key === '=')) { e.preventDefault(); this.bumpFont(1); return; }
      if (e.shiftKey && e.key === '_') { e.preventDefault(); this.bumpFont(-1); return; }
      if (e.key === '0') { e.preventDefault(); this.resetFont(); return; }
      
      // 翻页
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (!this.ctx.type) return;
        const all = this.getAllChapters();
        const idx = all.findIndex(c => c.type === this.ctx.type && c.key === this.ctx.key);
        if (idx < 0) return;
        if (e.key === 'ArrowLeft' && idx > 0) {
          e.preventDefault();
          this.goToChapter(all[idx - 1]);
        } else if (e.key === 'ArrowRight' && idx < all.length - 1) {
          e.preventDefault();
          this.goToChapter(all[idx + 1]);
        }
      }
    });
  },
  
  toggleKbdHint() {
    const h = document.getElementById('kbd-hint');
    h?.toggleAttribute('hidden');
  },
  
  toggleSidebar() {
    // 桌面：toggle 浮动 TOC；移动：toggle 抽屉
    if (window.innerWidth > 1024) {
      this.toggleTOC();
      return;
    }
    const sb = document.querySelector('.sidebar');
    const open = sb?.classList.toggle('open') || false;
    document.getElementById('sidebar-mask')?.classList.toggle('show', open);
    this.syncSidebarButtons(open);
  },
  toggleTOC() {
    const toc = document.getElementById('floating-toc');
    if (!toc) return;
    if (toc.classList.contains('visible')) {
      toc.classList.remove('visible');
      this._tocManuallyHidden = true;
    } else {
      // 若当前页有 TOC 数据则显示，否则提示
      if (this.ctx.type === 'beginner' || this.ctx.type === 'advanced') {
        this.renderTOC();
        toc.classList.add('visible');
        this._tocManuallyHidden = false;
      } else {
        this.showToast('当前页没有目录');
      }
    }
  },
  closeSidebar() {
    document.querySelector('.sidebar')?.classList.remove('open');
    document.getElementById('sidebar-mask')?.classList.remove('show');
    this.syncSidebarButtons(false);
  },

  syncSidebarButtons(open) {
    document.querySelectorAll('#menu-toggle, #mobile-menu-toggle').forEach((button) => {
      button.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (button.id === 'mobile-menu-toggle') {
        button.setAttribute('aria-label', open ? '关闭课程目录' : '打开课程目录');
      }
    });
  },

  // ---- 返回顶部 ----
  bindBackToTop() {
    const main = document.getElementById('main-content');
    const btn = document.getElementById('back-to-top');
    if (!main || !btn) return;
    const update = () => {
      const scrolled = main.scrollTop > 400;
      btn.classList.toggle('visible', scrolled);
    };
    main.addEventListener('scroll', update, { passive: true });
    btn.addEventListener('click', () => {
      main.scrollTo({ top: 0, behavior: 'smooth' });
    });
    update();
  },
  
  getAllChapters() {
    const list = [];
    Object.keys(CONTENT.beginner).sort().forEach(k => list.push({ type: 'beginner', key: k }));
    Object.keys(CONTENT.advanced).sort().forEach(k => list.push({ type: 'advanced', key: k }));
    return list;
  },
  
  goToChapter(c) {
    if (!c || !c.type) return;
    const page = c.type;  // 'beginner' | 'advanced'
    App.navigate({ page, key: c.key });
  },
  
  // ---- 搜索高亮（点击搜索结果跳到段落） ----
  bindSearchHighlight() {
    const input = document.getElementById('search-input');
    if (!input) return;
    let timer;
    const origHandler = input.oninput; // 不破坏原 handler
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = input.value.trim();
        if (!q) return;
        this.searchAndJump(q);
      }
    });
  },
  
  searchAndJump(q) {
    // 搜全部章节，第一个匹配的跳过去 + 高亮
    const lower = q.toLowerCase();
    const all = this.getAllChapters();
    for (const c of all) {
      const ch = c.type === 'beginner' ? CONTENT.beginner[c.key] : CONTENT.advanced[c.key];
      if (!ch || !ch.blocks) continue;
      const txt = (ch.title + ' ' + ch.hook + ' ' + JSON.stringify(ch.blocks)).toLowerCase();
      if (txt.includes(lower)) {
        this.goToChapter(c);
        setTimeout(() => this.highlightInPage(q), 200);
        return;
      }
    }
    this.showToast('没有找到匹配章节');
  },
  
  highlightInPage(q) {
    const main = document.querySelector('.tutorial-content');
    if (!main) return;
    // 移除旧的高亮
    main.querySelectorAll('mark.search-hit').forEach(m => {
      const t = document.createTextNode(m.textContent);
      m.parentNode.replaceChild(t, m);
    });
    // 高亮新词
    const re = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, null);
    const targets = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.parentNode.tagName === 'SCRIPT' || n.parentNode.tagName === 'STYLE') continue;
      if (n.parentNode.tagName === 'CODE' || n.parentNode.tagName === 'PRE') continue;
      if (n.textContent.match(re)) targets.push(n);
    }
    targets.forEach(node => {
      const span = document.createElement('span');
      span.innerHTML = node.textContent.replace(re, '<mark class="search-hit">$1</mark>');
      node.parentNode.replaceChild(span, node);
    });
    // 滚到第一个高亮
    const first = main.querySelector('mark.search-hit');
    if (first) {
      const mainEl = document.getElementById('main-content');
      mainEl.scrollTo({ top: first.offsetTop - mainEl.offsetTop - 80, behavior: 'smooth' });
    }
  },
  
  // ---- 导出 Markdown ----
  exportMarkdown() {
    const ch = this.getCurrentChapter();
    if (!ch) { this.showToast('当前页不可导出'); return; }
    let md = `# ${ch.title}\n\n`;
    if (ch.hook) md += `> ${ch.hook}\n\n`;
    if (ch.blocks) {
      ch.blocks.forEach(b => {
        if (b.type === 'h2') md += `## ${b.text}\n\n`;
        else if (b.type === 'h3') md += `### ${b.text}\n\n`;
        else if (b.type === 'h4') md += `#### ${b.text}\n\n`;
        else if (b.type === 'p') md += `${b.text}\n\n`;
        else if (b.type === 'ul' || b.type === 'ol') {
          b.items.forEach((it, i) => {
            const marker = b.type === 'ol' ? `${i+1}.` : '-';
            md += `${marker} ${it.text}\n`;
          });
          md += '\n';
        }
        else if (b.type === 'code') md += `\`\`\`\n${b.content}\n\`\`\`\n\n`;
        else if (b.type === 'quote') md += `> ${b.content}\n\n`;
        else if (b.type === 'table') {
          b.rows.forEach((r, i) => {
            md += `| ${r.join(' | ')} |\n`;
            if (i === 0) md += `| ${r.map(() => '---').join(' | ')} |\n`;
          });
          md += '\n';
        }
        else if (b.type === 'lesson-chart') {
          md += `![${b.title || b.name || '示意图'}](${b.name || ''})\n\n`;
          if (b.caption) md += `*${b.caption}*\n\n`;
        }
      });
    }
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${ch.title.replace(/[\\/:*?"<>|]/g, '_')}.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.showToast('已导出 Markdown');
  },
  
  // ---- PWA 注册 ----
  registerSW() {
    if (!('serviceWorker' in navigator)) return;
    // 仅 http(s) 协议下注册，避免 file:// 报错
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    // 仅本地开发或 https 才注册
    const isLocal = ['localhost', '127.0.0.1', '0.0.0.0'].includes(location.hostname);
    if (!isLocal && location.protocol !== 'https:') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(reg => console.log('[PWA] SW registered, scope:', reg.scope))
        .catch(err => console.warn('[PWA] SW register failed:', err));
    });
  },
};

function initV6() {
  V6.bindProgressBar();
  V6.bindKeys();
  V6.applyFont();
  V6.bindSearchHighlight();
  V6.bindBackToTop();
  V6.registerSW();
  
  // sidebar mask 点击关闭
  document.getElementById('sidebar-mask')?.addEventListener('click', () => V6.closeSidebar());
  
  // menu toggle（顶栏 ☰ 按钮 + 移动端汉堡按钮）→ 统一 toggleMenu
  document.getElementById('menu-toggle')?.addEventListener('click', () => V6.toggleSidebar());
  document.getElementById('mobile-menu-toggle')?.addEventListener('click', () => V6.toggleSidebar());
  
  // 字号按钮
  document.getElementById('font-decrease')?.addEventListener('click', () => V6.bumpFont(-1));
  document.getElementById('font-increase')?.addEventListener('click', () => V6.bumpFont(1));
  document.getElementById('font-reset')?.addEventListener('click', () => V6.resetFont());
  
  // 顶栏收藏浮层
  const bmBtn = document.getElementById('bookmark-menu-btn');
  const bmDd = document.getElementById('bookmark-dropdown');
  const bmClose = document.getElementById('bd-close');
  if (bmBtn && bmDd) {
    bmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      V6.renderBookmarkDropdown();
      V6.toggleBookmarkDropdown();
    });
    bmClose?.addEventListener('click', (e) => { e.stopPropagation(); V6.toggleBookmarkDropdown(false); });
    // 点击浮层内收藏项跳转
    bmDd.addEventListener('click', (e) => {
      const item = e.target.closest('.bd-item[data-go]');
      if (!item) return;
      const route = App.parseGo(item.dataset.go);
      V6.toggleBookmarkDropdown(false);
      App.navigate(route);
    });
    // 点击外部关闭
    document.addEventListener('click', (e) => {
      if (!bmDd.hidden && !bmDd.contains(e.target) && !bmBtn.contains(e.target)) {
        V6.toggleBookmarkDropdown(false);
      }
    });
  }
  // 初始化收藏徽章
  V6.renderBookmarkDropdown();
  
  // 暴露给其他函数用
  window.V6 = V6;
}
