// ============ 主题感知颜色 ============
// 根据当前 data-theme 返回适合明/暗模式的颜色
function chartTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return {
    axis: dark ? '#9a8a6a' : '#8a7958',
    grid: dark ? '#3a3128' : '#d6c9aa',
    zero: dark ? '#6b5e4a' : '#8a7958',
    spot: dark ? '#6ab8cc' : '#4a7c8c',
    strike: dark ? '#d49a5a' : '#8b5a2b',
    breakEven: dark ? '#e8a868' : '#b8763a',
    call: dark ? '#7ab87a' : '#5a8c5a',
    put: dark ? '#d47878' : '#b85959',
    hold: dark ? '#a89878' : '#8a7958',
    covered: dark ? '#7ab87a' : '#5a8c5a',
    protective: dark ? '#6ab8cc' : '#4a7c8c',
    bull: dark ? '#e8a868' : '#b8763a',
  };
}

// ============ Call/Put 盈亏计算器 ============
// 关键修复：输出区与控制区分离 —— 拖动滑块只重画输出区，不重建控制区
//           避免拖动中断；baseSpot 在控制区初始化时固定，作为滑块 min/max 基准
function payoffChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const params = JSON.parse(container.dataset.params || '{}');
  const baseSpot = parseFloat(params.spot) || 60000;   // 固定基准，定义滑块范围
  const baseStrike = parseFloat(params.strike) || 65000;

  let spot = baseSpot;
  let strike = baseStrike;
  let premium = parseFloat(params.premium) || 1500;
  let optionType = params.type || 'call';
  let position = params.position || 'buy';

  const outputId = `${containerId}-output`;
  const ctrlId = `${containerId}-controls`;

  // 一次性骨架
  container.innerHTML = `
    <div class="chart-output" id="${outputId}"></div>
    <div class="chart-controls" id="${ctrlId}"></div>
  `;

  // ---------- 输出区渲染（每次参数变更都调用） ----------
  function renderOutput() {
    const out = document.getElementById(outputId);
    if (!out) return;

    // 价格范围：基于 baseSpot 固定，避免拖动死锁
    const minPrice = baseSpot * 0.5;
    const maxPrice = baseSpot * 1.5;
    const step = (maxPrice - minPrice) / 100;

    // 盈亏序列
    const data = [];
    for (let price = minPrice; price <= maxPrice; price += step) {
      let pnl;
      if (optionType === 'call') {
        const intrinsic = Math.max(price - strike, 0);
        pnl = position === 'buy' ? intrinsic - premium : premium - intrinsic;
      } else {
        const intrinsic = Math.max(strike - price, 0);
        pnl = position === 'buy' ? intrinsic - premium : premium - intrinsic;
      }
      data.push({ price, pnl });
    }

    const width = 720;
    const height = 320;
    const padding = { top: 20, right: 20, bottom: 40, left: 60 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    const minPnl = Math.min(...data.map(d => d.pnl));
    const maxPnl = Math.max(...data.map(d => d.pnl));
    const pnlRange = Math.max(Math.abs(minPnl), Math.abs(maxPnl), 1) * 1.1;
    const xScale = (price) => padding.left + ((price - minPrice) / (maxPrice - minPrice)) * plotWidth;
    const yScale = (pnl) => padding.top + plotHeight / 2 - (pnl / pnlRange) * (plotHeight / 2);

    let pathD = '';
    data.forEach((d, i) => {
      pathD += (i === 0 ? 'M' : 'L') + xScale(d.price).toFixed(2) + ',' + yScale(d.pnl).toFixed(2) + ' ';
    });
    let fillD = pathD + `L ${xScale(maxPrice).toFixed(2)},${yScale(0).toFixed(2)} L ${xScale(minPrice).toFixed(2)},${yScale(0).toFixed(2)} Z`;

    const T = chartTheme();
    const lineColor = position === 'buy' ? T.call : T.put;
    const fillColor = position === 'buy' ? T.call + '26' : T.put + '26';

    // ---- 结构化盈亏计算（清理字符串混乱）----
    const breakEven = (function () {
      if (optionType === 'call') return position === 'buy' ? strike + premium : strike - premium;
      return position === 'buy' ? strike - premium : strike + premium;
    })();
    // 最大收益 / 最大亏损：null 表示无穷
    let maxProfit, maxLoss;
    if (optionType === 'call') {
      if (position === 'buy') { maxProfit = null; maxLoss = -premium; }
      else { maxProfit = premium; maxLoss = null; }
    } else {  // put
      if (position === 'buy') { maxProfit = strike - premium; maxLoss = -premium; }
      else { maxProfit = premium; maxLoss = -(strike - premium); }
    }
    const fmtPnl = (v) => v === null ? '∞' : (v >= 0 ? '+' : '−') + '$' + Math.abs(Math.round(v)).toLocaleString();

    out.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" class="payoff-svg">
        ${[-pnlRange, -pnlRange/2, 0, pnlRange/2, pnlRange].map(v => `
          <line x1="${padding.left}" y1="${yScale(v)}" x2="${width - padding.right}" y2="${yScale(v)}"
                stroke="${v === 0 ? T.zero : T.grid}" stroke-width="${v === 0 ? 1 : 0.5}" stroke-dasharray="${v === 0 ? '0' : '2,2'}"/>
          <text x="${padding.left - 5}" y="${yScale(v)}" fill="${T.axis}" font-size="10" text-anchor="end" dy="3">
            ${v >= 0 ? '+' : ''}${(v/1000).toFixed(1)}K
          </text>
        `).join('')}

        ${[minPrice, (minPrice+maxPrice)/2, maxPrice].map(p => `
          <text x="${xScale(p)}" y="${height - padding.bottom + 15}" fill="${T.axis}" font-size="10" text-anchor="middle">
            $${(p/1000).toFixed(1)}K
          </text>
        `).join('')}

        <path d="${fillD}" fill="${fillColor}"/>
        <path d="${pathD}" fill="none" stroke="${lineColor}" stroke-width="2.5"/>

        <line x1="${xScale(spot)}" y1="${padding.top}" x2="${xScale(spot)}" y2="${height - padding.bottom}"
              stroke="${T.spot}" stroke-width="1" stroke-dasharray="3,3"/>
        <text x="${xScale(spot)}" y="${padding.top - 5}" fill="${T.spot}" font-size="10" text-anchor="middle">
          现货 $${(spot/1000).toFixed(1)}K
        </text>

        <line x1="${xScale(strike)}" y1="${padding.top}" x2="${xScale(strike)}" y2="${height - padding.bottom}"
              stroke="${T.strike}" stroke-width="1" stroke-dasharray="3,3"/>
        <text x="${xScale(strike)}" y="${padding.top - 5}" fill="${T.strike}" font-size="10" text-anchor="middle">
          行权 $${(strike/1000).toFixed(1)}K
        </text>

        <circle cx="${xScale(breakEven)}" cy="${yScale(0)}" r="4" fill="${T.breakEven}"/>
        <text x="${xScale(breakEven)}" y="${yScale(0) - 8}" fill="${T.breakEven}" font-size="10" text-anchor="middle">
          平衡 $${breakEven.toFixed(0)}
        </text>
      </svg>

      <div class="payoff-stats">
        <div class="stat-item">
          <span class="stat-label">最大收益</span>
          <span class="stat-value" style="color: ${lineColor}">${fmtPnl(maxProfit)}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">最大亏损</span>
          <span class="stat-value" style="color: ${T.put}">${fmtPnl(maxLoss)}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">盈亏平衡</span>
          <span class="stat-value">$${breakEven.toFixed(0)}</span>
        </div>
      </div>

      <div class="highlight-box" style="margin-top: 16px;">
        <strong>📖 图怎么看：</strong>
        ${position === 'buy'
          ? `绿色曲线代表 <strong>买入 ${optionType === 'call' ? 'Call' : 'Put'}</strong> 的到期盈亏。标的 涨过平衡点就开始赚钱，最多赚 ${optionType === 'call' ? '无限' : '$'+(strike-premium)}；标的 跌到 0 你最多亏权利金。`
          : `红色曲线代表 <strong>卖出 ${optionType === 'call' ? 'Call' : 'Put'}</strong> 的到期盈亏。开盘先收权利金 ${premium}，标的 价格不动就白赚；但 ${optionType === 'call' ? '标的 涨破行权价就要亏，理论无限' : '标的 跌穿行权价就要亏'}。`
        }
      </div>
    `;
  }

  // ---------- 控制区渲染（仅一次） ----------
  function renderControls() {
    const ctrl = document.getElementById(ctrlId);
    if (!ctrl) return;
    ctrl.innerHTML = `
      <div class="greeks-controls" style="margin-top: 16px;">
        <h4 style="font-size: 13px; color: var(--accent-info); margin-bottom: 12px;">⚙️ 参数调整</h4>
        <div class="control-row">
          <label>标的 现货价: <span id="payoff-spot-val">$${spot.toLocaleString()}</span></label>
          <input type="range" id="payoff-spot" min="${Math.round(baseSpot*0.5)}" max="${Math.round(baseSpot*1.5)}" value="${spot}" step="${Math.round(baseSpot*0.005)}">
        </div>
        <div class="control-row">
          <label>行权价: <span id="payoff-strike-val">$${strike.toLocaleString()}</span></label>
          <input type="range" id="payoff-strike" min="${Math.round(baseSpot*0.5)}" max="${Math.round(baseSpot*1.5)}" value="${strike}" step="${Math.round(baseSpot*0.005)}">
        </div>
        <div class="control-row">
          <label>权利金: <span id="payoff-premium-val">$${premium.toLocaleString()}</span></label>
          <input type="range" id="payoff-premium" min="50" max="10000" value="${premium}" step="50">
        </div>
        <div class="control-row">
          <label>期权类型 & 方向:</label>
          <div class="btn-group" id="payoff-type-group">
            <button class="${optionType === 'call' && position === 'buy' ? 'btn-active' : 'btn-secondary'}" data-type="call" data-pos="buy">Buy Call</button>
            <button class="${optionType === 'call' && position === 'sell' ? 'btn-active' : 'btn-secondary'}" data-type="call" data-pos="sell">Sell Call</button>
            <button class="${optionType === 'put' && position === 'buy' ? 'btn-active' : 'btn-secondary'}" data-type="put" data-pos="buy">Buy Put</button>
            <button class="${optionType === 'put' && position === 'sell' ? 'btn-active' : 'btn-secondary'}" data-type="put" data-pos="sell">Sell Put</button>
          </div>
        </div>
      </div>
    `;

    // 绑定滑块（不重建 DOM，只更新数值 + 输出区 + label span）
    document.getElementById('payoff-spot').addEventListener('input', (e) => {
      spot = parseFloat(e.target.value);
      document.getElementById('payoff-spot-val').textContent = '$' + spot.toLocaleString();
      renderOutput();
    });
    document.getElementById('payoff-strike').addEventListener('input', (e) => {
      strike = parseFloat(e.target.value);
      document.getElementById('payoff-strike-val').textContent = '$' + strike.toLocaleString();
      renderOutput();
    });
    document.getElementById('payoff-premium').addEventListener('input', (e) => {
      premium = parseFloat(e.target.value);
      document.getElementById('payoff-premium-val').textContent = '$' + premium.toLocaleString();
      renderOutput();
    });
    // 类型按钮
    document.getElementById('payoff-type-group').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-type]');
      if (!btn) return;
      optionType = btn.dataset.type;
      position = btn.dataset.pos;
      document.querySelectorAll('#payoff-type-group button').forEach(b => {
        const on = b.dataset.type === optionType && b.dataset.pos === position;
        b.className = on ? 'btn-active' : 'btn-secondary';
      });
      renderOutput();
    });
  }

  renderControls();
  renderOutput();
}

window.payoffChart = payoffChart;

// ============ Greeks 滑块可视化 ============
// 简化的 Black-Scholes 计算
function normalCDF(x) {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);
  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1.0 + sign * y);
}

function normalPDF(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function calculateGreeks(spot, strike, time, iv, optionType = 'call') {
  const T = time / 365;
  const sigma = iv / 100; // iv 以百分比传入
  const r = 0.05;

  if (T <= 0) {
    const intrinsic = optionType === 'call' ? Math.max(spot - strike, 0) : Math.max(strike - spot, 0);
    return { delta: optionType === 'call' ? (spot > strike ? 1 : 0) : (spot < strike ? -1 : 0), gamma: 0, theta: 0, vega: 0, price: intrinsic };
  }

  const d1 = (Math.log(spot / strike) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  let delta, price;
  if (optionType === 'call') {
    delta = normalCDF(d1);
    price = spot * normalCDF(d1) - strike * Math.exp(-r * T) * normalCDF(d2);
  } else {
    delta = normalCDF(d1) - 1;
    price = strike * Math.exp(-r * T) * normalCDF(-d2) - spot * normalCDF(-d1);
  }

  const gamma = normalPDF(d1) / (spot * sigma * Math.sqrt(T));
  const vega = spot * normalPDF(d1) * Math.sqrt(T) / 100; // 每 1% IV 变化
  const theta = optionType === 'call'
    ? (-spot * normalPDF(d1) * sigma / (2 * Math.sqrt(T)) - r * strike * Math.exp(-r * T) * normalCDF(d2)) / 365
    : (-spot * normalPDF(d1) * sigma / (2 * Math.sqrt(T)) + r * strike * Math.exp(-r * T) * normalCDF(-d2)) / 365;

  return { delta, gamma, theta, vega, price };
}

function greeksChart(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const params = JSON.parse(container.dataset.params || '{}');
  const baseSpot = parseFloat(params.spot) || 60000;
  const baseStrike = parseFloat(params.strike) || 60000;
  let spot = baseSpot;
  let strike = baseStrike;
  let days = parseInt(params.days) || 30;
  let iv = parseFloat(params.iv) || 60;
  let optionType = params.type || 'call';
  let activeGreek = 'delta';

  const outputId = `${containerId}-output`;
  const ctrlId = `${containerId}-controls`;
  container.innerHTML = `
    <div class="chart-output" id="${outputId}"></div>
    <div class="chart-controls" id="${ctrlId}"></div>
  `;

  const greekInfo = {
    delta: {
      label: 'Delta (Δ)',
      color: '#4a7c8c',
      unit: '',
      formatY: v => v.toFixed(2),
      analogy: '就像车速表 — Delta 告诉你期权价格跟随 标的 变化的"速度"。Delta = 0.5 意味着 标的 涨 $100，期权大约涨 $50。',
      scenarios: (g, s, st) => {
        const abs = Math.abs(g.delta);
        let mood = '', advice = '';
        if (optionType === 'call') {
          if (abs > 0.8) { mood = '深度实值'; advice = 'Delta 很高，期权几乎跟着 标的 1:1 走。赚得多但如果 标的 跌，亏得也快。'; }
          else if (abs > 0.4) { mood = '平值附近'; advice = 'Delta 中等，涨跌都能感受到。这是性价比最高的区域。'; }
          else { mood = '虚值'; advice = 'Delta 很低，标的 小涨对期权影响不大。需要大涨才能赚钱。'; }
        } else {
          if (abs > 0.8) { mood = '深度实值'; advice = 'Put Delta 很负，标的 跌 $100 期权大约涨 $80+。保险效果最强。'; }
          else if (abs > 0.4) { mood = '平值附近'; advice = 'Delta 中等负值，涨跌灵敏度均衡。'; }
          else { mood = '虚值'; advice = 'Delta 接近 0，标的 小跌对 Put 影响不大。只有大跌才能赚钱。'; }
        }
        return { mood, advice, impact: `标的 涨跌 $1,000 → 期权约变动 $${(g.delta * 1000).toFixed(0)}` };
      }
    },
    gamma: {
      label: 'Gamma (Γ)',
      color: '#a855f7',
      unit: '',
      formatY: v => (v * 1000).toFixed(2) + '‰',
      analogy: '就像加速度 — Gamma 是 Delta 的变化速度。Gamma 高说明 Delta 变化快，也就是期权对 标的 价格变化越来越敏感（或越来越不敏感）。',
      scenarios: (g, s, st) => {
        const gVal = g.gamma * 1000;
        let mood = '', advice = '';
        if (gVal > 0.5) { mood = 'Gamma 很高'; advice = 'Delta 变化很快！意味着 标的 价格稍微一动，你的"车速"就会明显变化。到期日越近、越接近平值，Gamma 越大。'; }
        else if (gVal > 0.15) { mood = 'Gamma 中等'; advice = 'Delta 变化速度正常。价格变化对敏感度的影响适中。'; }
        else { mood = 'Gamma 较低'; advice = 'Delta 变化缓慢，期权敏感度比较稳定。深度实值或虚值时 Gamma 小。'; }
        return { mood, advice, impact: `标的 再涨 $1,000 → Delta 约增加 ${(g.gamma * 1000).toFixed(2)}‰` };
      }
    },
    theta: {
      label: 'Theta (θ)',
      color: '#ef4444',
      unit: '/天',
      formatY: v => '$' + v.toFixed(0),
      analogy: '就像冰淇淋融化 — 每过一天，期权就"融化"掉一点价值。Theta 就是每天融化的速度。买方每天亏这个数，卖方每天赚这个数。',
      scenarios: (g, s, st) => {
        const daily = Math.abs(g.theta);
        let mood = '', advice = '';
        if (daily > 100) { mood = '时间损耗很快'; advice = `每天亏 $${daily.toFixed(0)}！快到期 + 接近平值 = 融化最快。如果做买方，要特别注意时间风险。`; }
        else if (daily > 30) { mood = '时间损耗中等'; advice = `每天亏 $${daily.toFixed(0)}。还能接受，但一周下来也有 $${(daily * 7).toFixed(0)} 的损耗。`; }
        else { mood = '时间损耗较慢'; advice = `每天只亏 $${daily.toFixed(0)}。到期日远或深度实值/虚值时损耗慢。`; }
        return { mood, advice, impact: `持有 ${days} 天 → 时间价值损耗约 $${(g.theta * days).toFixed(0)}` };
      }
    },
    vega: {
      label: 'Vega (ν)',
      color: '#10b981',
      unit: '',
      formatY: v => '$' + v.toFixed(0),
      analogy: '就像天气预报对机票价格的影响 — 市场越恐慌（IV 越高），期权越贵。Vega 告诉你 IV 变动 1%，期权价格变化多少。',
      scenarios: (g, s, st) => {
        const vVal = Math.abs(g.vega);
        let mood = '', advice = '';
        if (vVal > 100) { mood = '对波动率很敏感'; advice = `IV 涨 1%，期权涨 $${vVal.toFixed(0)}。市场恐慌时你赚得多，但冷静下来也亏得多。`; }
        else if (vVal > 30) { mood = '对波动率中等敏感'; advice = `IV 涨 1%，期权变动 $${vVal.toFixed(0)}。波动率影响适中。`; }
        else { mood = '对波动率不敏感'; advice = `IV 变动 1% 期权只变 $${vVal.toFixed(0)}。快到期或深度实值/虚值时 Vega 小。`; }
        return { mood, advice, impact: `IV 从 ${iv}% 变到 ${iv + 10}% → 期权约变动 $${(g.vega * 10).toFixed(0)}` };
      }
    }
  };

  function renderOutput() {
    const out = document.getElementById(outputId);
    if (!out) return;

    const greeks = calculateGreeks(spot, strike, days, iv, optionType);
    const info = greekInfo[activeGreek];
    const scenario = info.scenarios(greeks, spot, strike);

    // Data for the selected greek
    const spots = [];
    for (let s = baseSpot * 0.7; s <= baseSpot * 1.3; s += baseSpot * 0.005) spots.push(s);

    const data = spots.map(s => {
      const g = calculateGreeks(s, strike, days, iv, optionType);
      return { x: s, y: g[activeGreek] };
    });

    const width = 720;
    const height = 340;
    const padding = { top: 30, right: 30, bottom: 50, left: 65 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    const minX = spots[0], maxX = spots[spots.length - 1];
    const xScale = (x) => padding.left + ((x - minX) / (maxX - minX)) * plotWidth;

    const rawY = data.map(d => d.y);
    const minY = Math.min(...rawY);
    const maxY = Math.max(...rawY);
    const yPad = (maxY - minY) * 0.1 || 1;
    const yMin = minY - yPad;
    const yMax = maxY + yPad;
    const yScale = (y) => padding.top + plotHeight - ((y - yMin) / (yMax - yMin)) * plotHeight;

    // Build path
    let pathD = '';
    data.forEach((d, i) => {
      pathD += (i === 0 ? 'M' : 'L') + xScale(d.x).toFixed(2) + ',' + yScale(d.y).toFixed(2) + ' ';
    });

    // Gradient area under curve
    const zeroY = yScale(0);
    const areaFill = activeGreek === 'theta'
      ? (yMin < 0 ? `M${xScale(minX).toFixed(2)},${zeroY.toFixed(2)} L${pathD.replace(/^M/, 'M').split('L').map((_, i, a) => {
          if (i === 0) return a[0].replace('M', 'L');
          return _;
        }).join(' ')} L${xScale(maxX).toFixed(2)},${zeroY.toFixed(2)} Z` : '')
      : '';

    // Y ticks
    const yTicks = 5;
    const yStep = (yMax - yMin) / yTicks;
    let yTickHtml = '';
    for (let i = 0; i <= yTicks; i++) {
      const v = yMin + i * yStep;
      const y = yScale(v);
      yTickHtml += `
        <line x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}"
              stroke="var(--border-light)" stroke-width="0.5" stroke-dasharray="2,2"/>
        <text x="${padding.left - 5}" y="${(y + 3).toFixed(1)}" fill="var(--text-muted)" font-size="10" text-anchor="end">
          ${info.formatY(v)}
        </text>`;
    }

    // X ticks
    const xTicks = 5;
    const xStep = (maxX - minX) / xTicks;
    let xTickHtml = '';
    for (let i = 0; i <= xTicks; i++) {
      const v = minX + i * xStep;
      xTickHtml += `
        <text x="${xScale(v).toFixed(1)}" y="${height - padding.bottom + 18}" fill="var(--text-muted)" font-size="10" text-anchor="middle">
          $${(v / 1000).toFixed(0)}K
        </text>`;
    }

    // Strike marker
    const strikeX = xScale(strike);
    const isInRange = strike >= minX && strike <= maxX;
    const strikeHtml = isInRange ? `
        <line x1="${strikeX.toFixed(1)}" y1="${padding.top}" x2="${strikeX.toFixed(1)}" y2="${height - padding.bottom}"
              stroke="var(--accent-primary)" stroke-width="1.5" stroke-dasharray="4,3"/>
        <text x="${strikeX.toFixed(1)}" y="${padding.top - 3}" fill="var(--accent-primary)" font-size="10" text-anchor="middle">
          行权价
        </text>` : '';

    // Zero line for delta/gamma
    const zeroHtml = (activeGreek === 'delta' || activeGreek === 'gamma') ?
      `<line x1="${padding.left}" y1="${zeroY.toFixed(1)}" x2="${width - padding.right}" y2="${zeroY.toFixed(1)}"
            stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3,3"/>` : '';

    out.innerHTML = `
      <div class="greeks-summary">
        ${['delta', 'gamma', 'theta', 'vega'].map(key => {
          const gi = greekInfo[key];
          const val = key === 'gamma' ? (greeks[key] * 1000).toFixed(3) + '‰'
                   : key === 'theta' ? '$' + greeks[key].toFixed(2) + '/天'
                   : key === 'vega' ? '$' + greeks[key].toFixed(2)
                   : greeks[key].toFixed(3);
          return `<div class="gs-card${key === activeGreek ? ' active' : ''}" data-greek="${key}" style="--gc: ${gi.color}">
            <div class="gs-label">${gi.label.split(' ')[0]}</div>
            <div class="gs-val" style="color: ${gi.color}">${val}</div>
          </div>`;
        }).join('')}
      </div>

      <div class="greeks-main">
        <div class="gm-tabs">
          ${['delta', 'gamma', 'theta', 'vega'].map(key => {
            const gi = greekInfo[key];
            return `<button class="gm-tab${key === activeGreek ? ' active' : ''}" data-greek="${key}">
              <span class="gm-dot" style="background:${gi.color}"></span>
              ${gi.label}
            </button>`;
          }).join('')}
        </div>

        <div class="gm-chart-wrap">
          <svg viewBox="0 0 ${width} ${height}" class="greek-svg-lg">
            ${zeroHtml}
            ${yTickHtml}
            ${xTickHtml}
            ${strikeHtml}
            <path d="${pathD}" fill="none" stroke="${info.color}" stroke-width="2.5"/>
            <circle cx="${xScale(spot).toFixed(1)}" cy="${yScale(greeks[activeGreek]).toFixed(1)}" r="5" fill="${info.color}" stroke="var(--bg-card)" stroke-width="2"/>
            <line x1="${xScale(spot).toFixed(1)}" y1="${padding.top}" x2="${xScale(spot).toFixed(1)}" y2="${height - padding.bottom}"
                  stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3,3"/>
            <text x="${xScale(spot).toFixed(1)}" y="${height - padding.bottom + 32}" fill="var(--text-primary)" font-size="10" font-weight="600" text-anchor="middle">
              当前 $${(spot / 1000).toFixed(1)}K
            </text>
          </svg>
        </div>

        <div class="gm-analogy">
          <div class="gm-analogy-icon">💡</div>
          <div class="gm-analogy-text">${info.analogy}</div>
        </div>

        <div class="gm-scenario" style="border-left-color: ${info.color}">
          <div class="gm-s-tag" style="background: ${info.color}20; color: ${info.color}">${scenario.mood}</div>
          <div class="gm-s-impact">${scenario.impact}</div>
          <div class="gm-s-advice">${scenario.advice}</div>
        </div>
      </div>
    `;

    // Bind tab clicks
    out.querySelectorAll('.gm-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeGreek = tab.dataset.greek;
        renderOutput();
      });
    });
    // Click summary cards to switch too
    out.querySelectorAll('.gs-card').forEach(card => {
      card.addEventListener('click', () => {
        activeGreek = card.dataset.greek;
        renderOutput();
      });
    });
  }

  function renderControls() {
    const ctrl = document.getElementById(ctrlId);
    if (!ctrl) return;
    ctrl.innerHTML = `
      <div class="greeks-controls">
        <div class="control-row">
          <label>当前 标的 价格: <span id="greeks-spot-val">$${spot.toLocaleString()}</span></label>
          <input type="range" id="greeks-spot-input" min="${Math.round(baseSpot * 0.7)}" max="${Math.round(baseSpot * 1.3)}" value="${spot}" step="${Math.round(baseSpot * 0.005)}">
        </div>
        <div class="control-row">
          <label>行权价: <span id="greeks-strike-val">$${strike.toLocaleString()}</span></label>
          <input type="range" id="greeks-strike-input" min="${Math.round(baseStrike * 0.7)}" max="${Math.round(baseStrike * 1.3)}" value="${strike}" step="${Math.round(baseStrike * 0.005)}">
        </div>
        <div class="control-row">
          <label>到期天数: <span id="greeks-days-val">${days}</span></label>
          <input type="range" id="greeks-days-input" min="1" max="180" value="${days}" step="1">
        </div>
        <div class="control-row">
          <label>隐含波动率 (IV): <span id="greeks-iv-val">${iv}%</span></label>
          <input type="range" id="greeks-iv-input" min="20" max="200" value="${iv}" step="1">
        </div>
        <div class="control-row">
          <label>期权类型:</label>
          <div class="btn-group" id="greeks-type-group">
            <button class="${optionType === 'call' ? 'btn-active' : 'btn-secondary'}" data-type="call">Call</button>
            <button class="${optionType === 'put' ? 'btn-active' : 'btn-secondary'}" data-type="put">Put</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('greeks-spot-input').addEventListener('input', (e) => {
      spot = parseFloat(e.target.value);
      document.getElementById('greeks-spot-val').textContent = '$' + spot.toLocaleString();
      renderOutput();
    });
    document.getElementById('greeks-strike-input').addEventListener('input', (e) => {
      strike = parseFloat(e.target.value);
      document.getElementById('greeks-strike-val').textContent = '$' + strike.toLocaleString();
      renderOutput();
    });
    document.getElementById('greeks-days-input').addEventListener('input', (e) => {
      days = parseInt(e.target.value);
      document.getElementById('greeks-days-val').textContent = days;
      renderOutput();
    });
    document.getElementById('greeks-iv-input').addEventListener('input', (e) => {
      iv = parseFloat(e.target.value);
      document.getElementById('greeks-iv-val').textContent = iv + '%';
      renderOutput();
    });
    document.getElementById('greeks-type-group').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-type]');
      if (!btn) return;
      optionType = btn.dataset.type;
      document.querySelectorAll('#greeks-type-group button').forEach(b => {
        b.className = b.dataset.type === optionType ? 'btn-active' : 'btn-secondary';
      });
      renderOutput();
    });
  }

  renderControls();
  renderOutput();
}

window.greeksChart = greeksChart;

// ============ 三策略对比器 ============
function strategyCompare(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const params = JSON.parse(container.dataset.params || '{}');
  const baseSpot = parseFloat(params.spot) || 60000;
  let spot = baseSpot;
  let strike = parseFloat(params.strike) || 65000;
  let premium = parseFloat(params.premium) || 1500;
  let protectedStrike = parseFloat(params.protectedStrike) || 55000;
  let protectedPremium = parseFloat(params.protectedPremium) || 800;
  let highStrike = parseFloat(params.highStrike) || 68000;
  let highPremium = parseFloat(params.highPremium) || 600;

  let activeStrategy = 0;

  const outputId = `${containerId}-output`;
  const ctrlId = `${containerId}-controls`;
  container.innerHTML = `
    <div class="chart-output" id="${outputId}"></div>
    <div class="chart-controls" id="${ctrlId}"></div>
  `;

  function coveredCall(price) {
    const callPnl = highPremium - Math.max(price - highStrike, 0);
    return (price - spot) + callPnl;
  }
  function protectivePut(price) {
    const putPnl = Math.max(protectedStrike - price, 0) - protectedPremium;
    return (price - spot) + putPnl;
  }
  function bullSpread(price) {
    const longPnl = Math.max(price - strike, 0) - premium;
    const shortPnl = highPremium - Math.max(price - highStrike, 0);
    return longPnl + shortPnl;
  }
  function holdOnly(price) { return price - spot; }

  const T = chartTheme();
  const holdRef = { name: '持有 标的（参考）', fn: holdOnly, color: T.hold };
  const activeStrategies = [
    { name: '备兑开仓', subtitle: 'Covered Call', fn: coveredCall, color: T.covered,
      desc: '持有 标的 + 卖出 Call 收租金', fit: '适合：不看大涨',
      maxProfit: '有限（封顶在行权价）', maxLoss: '标的 归零',
      keys: ['highStrike', 'highPremium'] },
    { name: '保护性看跌', subtitle: 'Protective Put', fn: protectivePut, color: T.protective,
      desc: '持有 标的 + 买入 Put 买保险', fit: '适合：怕下跌',
      maxProfit: '无限', maxLoss: '封底在保底价',
      keys: ['protectedStrike', 'protectedPremium'] },
    { name: '牛市价差', subtitle: 'Bull Spread', fn: bullSpread, color: T.bull,
      desc: '买 Call + 卖更高 Call，降低成本', fit: '适合：温和看涨',
      maxProfit: '有限', maxLoss: '封顶在净权利金',
      keys: ['strike', 'premium', 'highStrike', 'highPremium'] },
  ];

  function renderOutput() {
    const out = document.getElementById(outputId);
    if (!out) return;

    const minPrice = baseSpot * 0.5;
    const maxPrice = baseSpot * 1.5;
    const step = (maxPrice - minPrice) / 100;
    const cur = activeStrategies[activeStrategy];

    const curPoints = Array.from({ length: 101 }, (_, i) => {
      const price = minPrice + i * step;
      return { price, pnl: cur.fn(price) };
    });
    const holdPoints = Array.from({ length: 101 }, (_, i) => {
      const price = minPrice + i * step;
      return { price, pnl: holdRef.fn(price) };
    });

    const allPnl = [...curPoints.map(p => p.pnl), ...holdPoints.map(p => p.pnl)];
    const minPnl = Math.min(...allPnl);
    const maxPnl = Math.max(...allPnl);
    const range = Math.max(Math.abs(minPnl), Math.abs(maxPnl), 1) * 1.15;

    const width = 720;
    const height = 360;
    const padding = { top: 30, right: 20, bottom: 50, left: 60 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;

    const xScale = (x) => padding.left + ((x - minPrice) / (maxPrice - minPrice)) * plotWidth;
    const yScale = (y) => padding.top + plotHeight / 2 - (y / range) * (plotHeight / 2);

    let holdPathD = '';
    holdPoints.forEach((p, i) => {
      holdPathD += (i === 0 ? 'M' : 'L') + xScale(p.price).toFixed(2) + ',' + yScale(p.pnl).toFixed(2) + ' ';
    });
    let curPathD = '';
    curPoints.forEach((p, i) => {
      curPathD += (i === 0 ? 'M' : 'L') + xScale(p.price).toFixed(2) + ',' + yScale(p.pnl).toFixed(2) + ' ';
    });

    const yTicks = [];
    for (let v = -range; v <= range; v += range / 2) yTicks.push(v);

    out.innerHTML = `
      <div class="strat-tabs">
        ${activeStrategies.map((s, i) => `
          <button class="strat-tab${i === activeStrategy ? ' active' : ''}" data-idx="${i}">
            <span class="strat-tab-dot" style="background:${s.color}"></span>
            ${s.name}
          </button>
        `).join('')}
      </div>
      <svg viewBox="0 0 ${width} ${height}" class="strategy-svg">
        <line x1="${padding.left}" y1="${yScale(0)}" x2="${width - padding.right}" y2="${yScale(0)}"
              stroke="var(--border)" stroke-width="1"/>
        ${yTicks.filter(v => Math.abs(v) > range * 0.01).map(v => `
          <line x1="${padding.left}" y1="${yScale(v)}" x2="${width - padding.right}" y2="${yScale(v)}"
                stroke="var(--border-light)" stroke-width="0.5" stroke-dasharray="2,2"/>
          <text x="${padding.left - 5}" y="${yScale(v)}" fill="var(--text-muted)" font-size="10" text-anchor="end" dy="3">
            ${v >= 0 ? '+' : ''}$${(v / 1000).toFixed(1)}K
          </text>
        `).join('')}
        ${[minPrice, spot, maxPrice].map(p => `
          <text x="${xScale(p)}" y="${height - padding.bottom + 15}" fill="var(--text-muted)" font-size="10" text-anchor="middle">
            $${(p / 1000).toFixed(0)}K
          </text>
        `).join('')}
        <path d="${holdPathD}" fill="none" stroke="${holdRef.color}" stroke-width="1.5" stroke-dasharray="6,4" opacity="0.45"/>
        <path d="${curPathD}" fill="none" stroke="${cur.color}" stroke-width="2.8"/>
        <line x1="${xScale(spot)}" y1="${padding.top}" x2="${xScale(spot)}" y2="${height - padding.bottom}"
              stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="3,3"/>
        <text x="${xScale(spot)}" y="${padding.top - 5}" fill="var(--text-muted)" font-size="10" text-anchor="middle">当前价格</text>
        <line x1="${width - padding.right - 145}" y1="${padding.top + 8}" x2="${width - padding.right - 125}" y2="${padding.top + 8}"
              stroke="${holdRef.color}" stroke-width="1.5" stroke-dasharray="6,4" opacity="0.5"/>
        <text x="${width - padding.right - 120}" y="${padding.top + 12}" fill="var(--text-muted)" font-size="10">无策略（参考）</text>
        <line x1="${width - padding.right - 145}" y1="${padding.top + 24}" x2="${width - padding.right - 125}" y2="${padding.top + 24}"
              stroke="${cur.color}" stroke-width="2.8"/>
        <text x="${width - padding.right - 120}" y="${padding.top + 28}" fill="var(--text-primary)" font-size="10" font-weight="bold">${cur.name}</text>
      </svg>
      <div class="strat-detail-card" style="border-left-color:${cur.color}">
        <div class="strat-detail-header">
          <span class="strat-detail-name" style="color:${cur.color}">${cur.name}</span>
          <span class="strat-detail-sub">${cur.subtitle}</span>
        </div>
        <div class="strat-detail-desc">${cur.desc}</div>
        <div class="strat-detail-meta">
          <span class="strat-fit">${cur.fit}</span>
          <span class="strat-pnl-item"><span class="strat-pnl-label">最大收益</span><strong>${cur.maxProfit}</strong></span>
          <span class="strat-pnl-item"><span class="strat-pnl-label">最大亏损</span><strong>${cur.maxLoss}</strong></span>
        </div>
      </div>
    `;

    out.querySelectorAll('.strat-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeStrategy = parseInt(tab.dataset.idx);
        renderOutput();
        renderControls();
      });
    });
  }

  function renderControls() {
    const ctrl = document.getElementById(ctrlId);
    if (!ctrl) return;
    const cur = activeStrategies[activeStrategy];

    let html = '<div class="strategy-controls">';
    html += `
      <div class="control-row">
        <label>标的 现货价: <span id="strat-spot-val">$${spot.toLocaleString()}</span></label>
        <input type="range" class="strat-input" data-key="spot" min="${Math.round(baseSpot * 0.7)}" max="${Math.round(baseSpot * 1.3)}" value="${spot}" step="${Math.round(baseSpot * 0.005)}">
      </div>`;
    if (cur.keys.includes('highStrike')) {
      html += `
      <div class="control-row">
        <label>卖出 Call 行权价: <span id="strat-highStrike-val">$${highStrike.toLocaleString()}</span></label>
        <input type="range" class="strat-input" data-key="highStrike" min="${Math.round(baseSpot * 0.95)}" max="${Math.round(baseSpot * 1.4)}" value="${highStrike}" step="500">
      </div>`;
    }
    if (cur.keys.includes('highPremium')) {
      html += `
      <div class="control-row">
        <label>卖出 Call 权利金: <span id="strat-highPremium-val">$${highPremium}</span></label>
        <input type="range" class="strat-input" data-key="highPremium" min="100" max="3000" value="${highPremium}" step="50">
      </div>`;
    }
    if (cur.keys.includes('protectedStrike')) {
      html += `
      <div class="control-row">
        <label>买入 Put 行权价: <span id="strat-protectedStrike-val">$${protectedStrike.toLocaleString()}</span></label>
        <input type="range" class="strat-input" data-key="protectedStrike" min="${Math.round(baseSpot * 0.6)}" max="${Math.round(baseSpot * 0.95)}" value="${protectedStrike}" step="500">
      </div>`;
    }
    if (cur.keys.includes('protectedPremium')) {
      html += `
      <div class="control-row">
        <label>买入 Put 权利金: <span id="strat-protectedPremium-val">$${protectedPremium}</span></label>
        <input type="range" class="strat-input" data-key="protectedPremium" min="100" max="3000" value="${protectedPremium}" step="50">
      </div>`;
    }
    if (cur.keys.includes('strike')) {
      html += `
      <div class="control-row">
        <label>牛市价差低行权价: <span id="strat-strike-val">$${strike.toLocaleString()}</span></label>
        <input type="range" class="strat-input" data-key="strike" min="${Math.round(baseSpot * 0.85)}" max="${Math.round(baseSpot * 1.05)}" value="${strike}" step="500">
      </div>`;
    }
    if (cur.keys.includes('premium')) {
      html += `
      <div class="control-row">
        <label>牛市价差买入 Call 权利金: <span id="strat-premium-val">$${premium}</span></label>
        <input type="range" class="strat-input" data-key="premium" min="200" max="5000" value="${premium}" step="100">
      </div>`;
    }
    html += '</div>';
    ctrl.innerHTML = html;

    ctrl.querySelectorAll('.strat-input').forEach(input => {
      input.addEventListener('input', (e) => {
        const key = e.target.dataset.key;
        const v = parseFloat(e.target.value);
        if (key === 'spot') spot = v;
        else if (key === 'strike') strike = v;
        else if (key === 'premium') premium = v;
        else if (key === 'protectedStrike') protectedStrike = v;
        else if (key === 'protectedPremium') protectedPremium = v;
        else if (key === 'highStrike') highStrike = v;
        else if (key === 'highPremium') highPremium = v;
        const span = document.getElementById(`strat-${key}-val`);
        if (span) span.textContent = '$' + v.toLocaleString();
        renderOutput();
      });
    });
  }

  renderControls();
  renderOutput();
}


window.strategyCompare = strategyCompare;

// ============ 决策树（带 history 栈 · 支持「上一步」） ============
function decisionTree(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  let step = 0;
  let answers = {};
  const history = [];   // 每次前进 push 快照

  const questions = [
    {
      q: '你目前持有 标的 吗？',
      key: 'has标的',
      options: [
        { label: '有', value: 'yes', next: 1 },
        { label: '没有', value: 'no', next: 3 },
      ],
    },
    {
      q: '你担心短期内 标的 会大幅下跌吗？',
      key: 'worryDown',
      options: [
        { label: '担心', value: 'yes', strategy: 'protective_put' },
        { label: '不担心', value: 'no', next: 2 },
      ],
    },
    {
      q: '你认为 标的 短期会大涨（超过 15%）吗？',
      key: 'bullRun',
      options: [
        { label: '会', value: 'yes', strategy: 'hold' },
        { label: '不会', value: 'no', strategy: 'covered_call' },
      ],
    },
    {
      q: '你看好 标的 上涨吗？',
      key: 'bullish',
      options: [
        { label: '看好', value: 'yes', next: 4 },
        { label: '看跌', value: 'no', next: 5 },
      ],
    },
    {
      q: '你觉得直接买 Call 太贵吗？',
      key: 'tooExpensive',
      options: [
        { label: '嫌贵', value: 'yes', strategy: 'bull_spread' },
        { label: '不嫌', value: 'no', strategy: 'long_call' },
      ],
    },
    {
      q: '你预期会温和下跌（5-15%）还是暴跌？',
      key: 'downHow',
      options: [
        { label: '温和下跌', value: 'mild', strategy: 'bear_spread' },
        { label: '暴跌或不确定', value: 'crash', strategy: 'long_put' },
      ],
    },
  ];

  const strategies = {
    hold: {
      title: '继续持有现货',
      desc: '如果你已经持有 标的 且认为会大涨，最简单的做法就是继续持有。',
      actions: [
        '持有 1 标的 现货',
        '不操作，耐心等待',
        '如果担心大幅波动，可以叠加保护性看跌',
      ],
      color: '#64748b',
    },
    covered_call: {
      title: '备兑开仓 (Covered Call)',
      desc: '持有 标的 + 卖出 Call 收权利金。适合：长期看好但不急涨。',
      actions: [
        '持有 1 标的 现货',
        '卖出 1 张 OTM Call（行权价 = 现价 + 10-15%）',
        '建议到期日：2-4 周',
        '预期年化收益：8-12%',
      ],
      color: '#10b981',
    },
    protective_put: {
      title: '保护性看跌 (Protective Put)',
      desc: '持有 标的 + 买入 Put 当保险。适合：担心短期下跌或重大事件。',
      actions: [
        '持有 1 标的 现货',
        '买入 1 张 OTM Put（行权价 = 现价 - 8-15%）',
        '建议到期日：2-4 周',
        '最大亏损被限制在保底价',
      ],
      color: '#4a7c8c',
    },
    bull_spread: {
      title: '牛市价差 (Bull Call Spread)',
      desc: '买入 ATM Call + 卖出 OTM Call。适合：温和看涨、降低成本。',
      actions: [
        '买入 1 张 ATM Call',
        '卖出 1 张 OTM Call（间距 5-10%）',
        '净花费比直接买 Call 少 40-60%',
        '放弃暴涨空间换取更低成本',
      ],
      color: '#d4a857',
    },
    long_call: {
      title: '买入看涨期权 (Long Call)',
      desc: '直接买入 Call 押注上涨。适合：判断会大涨、想要无限收益。',
      actions: [
        '买入 1 张 ATM 或轻度 OTM Call',
        '建议到期日：30-60 天',
        '最大亏损 = 权利金',
        '涨多少赚多少（理论无限）',
      ],
      color: '#10b981',
    },
    bear_spread: {
      title: '熊市价差 (Bear Put Spread)',
      desc: '买入 ATM Put + 卖出更低行权价 Put。适合：温和看跌、降低成本。',
      actions: [
        '买入 1 张 ATM Put',
        '卖出 1 张更低行权价 Put',
        '净花费比直接买 Put 少',
        '放弃暴跌空间',
      ],
      color: '#ef4444',
    },
    long_put: {
      title: '买入看跌期权 (Long Put)',
      desc: '直接买入 Put 押注下跌。适合：判断会暴跌或对冲现有 标的 风险。',
      actions: [
        '买入 1 张 OTM Put',
        '建议到期日：30-60 天',
        '最大亏损 = 权利金',
        '暴跌多少赚多少',
      ],
      color: '#ef4444',
    },
  };

  function render() {
    if (step === -1) {
      // 显示结果
      const strategy = strategies[answers.strategy];
      const canBack = history.length > 0;
      container.innerHTML = `
        <div class="strategy-result" style="border-color: ${strategy.color}">
          <div class="result-header" style="background: ${strategy.color}">
            <h3>${strategy.title}</h3>
          </div>
          <div class="result-body">
            <p class="result-desc">${strategy.desc}</p>
            <h4>具体操作：</h4>
            <ul>
              ${strategy.actions.map(a => `<li>${a}</li>`).join('')}
            </ul>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              ${canBack ? '<button class="btn-secondary" id="back-btn">← 上一步</button>' : ''}
              <button class="btn-active" id="restart-btn">重新选择</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('restart-btn').onclick = () => {
        step = 0;
        answers = {};
        history.length = 0;
        render();
      };
      const backBtn = document.getElementById('back-btn');
      if (backBtn) backBtn.onclick = () => { goBack(); };
      return;
    }

    const q = questions[step];
    const canBack = history.length > 0;
    container.innerHTML = `
      <div class="decision-question">
        <div class="question-progress">问题 ${step + 1} / ${questions.length}</div>
        <h3 class="question-text">${q.q}</h3>
        <div class="question-options">
          ${q.options.map(opt => `
            <button class="option-btn" data-value="${opt.value}" data-next="${opt.next || ''}" data-strategy="${opt.strategy || ''}">
              ${opt.label}
            </button>
          `).join('')}
        </div>
        ${canBack ? '<div style="margin-top: 24px;"><button class="btn-secondary" id="back-btn">← 上一步</button></div>' : ''}
      </div>
    `;

    container.querySelectorAll('.option-btn').forEach(btn => {
      btn.onclick = () => {
        const value = btn.dataset.value;
        const next = btn.dataset.next ? parseInt(btn.dataset.next) : null;
        const strategy = btn.dataset.strategy;
        // 保存快照（用于上一步）
        history.push({ step, answers: { ...answers } });
        answers[q.key] = value;
        if (strategy) {
          answers.strategy = strategy;
          step = -1;
        } else if (next !== null) {
          step = next;
        } else {
          step = -1;
        }
        render();
      };
    });
    const backBtn = document.getElementById('back-btn');
    if (backBtn) backBtn.onclick = () => { goBack(); };
  }

  function goBack() {
    const snap = history.pop();
    if (!snap) return;
    step = snap.step;
    answers = snap.answers;
    render();
  }

  render();
}

// ============ 仓位计算器（美股专属重点工具）============
// 按 1-2% 法则算可交易张数，可视化仓位占比，红线预警
function positionCalc(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const params = JSON.parse(container.dataset.params || '{}');
  let account = parseFloat(params.account) || 50000;
  let riskPct = parseFloat(params.riskPct) || 2;      // 单笔风险 %
  let perCost = parseFloat(params.perCost) || 300;    // 单张最大亏损（买方=权利金，卖方=最坏亏损）

  const outputId = `${containerId}-output`;
  const ctrlId = `${containerId}-controls`;

  container.innerHTML = `
    <div class="chart-output" id="${outputId}"></div>
    <div class="chart-controls" id="${ctrlId}"></div>
  `;

  function fmt(n) {
    return '$' + Math.round(n).toLocaleString();
  }

  function renderOutput() {
    const out = document.getElementById(outputId);
    if (!out) return;

    const riskBudget = account * riskPct / 100;        // 单笔风险预算
    const maxContracts = Math.floor(riskBudget / perCost); // 可交易张数（向下取整）
    const actualContracts = Math.max(0, maxContracts);
    const actualCost = actualContracts * perCost;      // 实际本笔风险
    const actualRiskPct = actualCost / account * 100;  // 实际风险比例
    const positionRatio = actualCost / account * 100;  // 仓位占比

    // 红线判断：单笔风险 >2% 超标，期权总仓位 >30% 超标
    const riskOK = actualRiskPct <= 2.001;
    const positionOK = positionRatio <= 30.001;
    const status = riskOK && positionOK ? 'safe' : 'danger';
    const statusText = riskOK && positionOK
      ? `✓ 符合 1-2% 法则（实际风险 ${actualRiskPct.toFixed(2)}%）`
      : `✗ 超出红线！单笔风险 ${actualRiskPct.toFixed(2)}%${!positionOK ? `，仓位占比 ${positionRatio.toFixed(1)}% > 30%` : ''}`;
    const statusColor = riskOK && positionOK ? 'var(--accent-call)' : 'var(--accent-put)';

    const T = chartTheme();

    // SVG：双条形图（风险预算 vs 实际占用，以及仓位占比）
    const W = 640, H = 200;
    const barH = 26, gap = 14, leftPad = 140, rightPad = 30, topPad = 30;
    const plotW = W - leftPad - rightPad;

    // 条 1：单笔风险（actualCost / account，红线在 2%）
    const riskBarW = Math.min(plotW, (actualRiskPct / 5) * plotW); // 5% 满刻度
    const riskLimitX = leftPad + (2 / 5) * plotW; // 2% 红线
    // 条 2：仓位占比（actualCost / account，红线在 30%）
    const posBarW = Math.min(plotW, (positionRatio / 50) * plotW); // 50% 满刻度
    const posLimitX = leftPad + (30 / 50) * plotW; // 30% 红线

    const riskColor = riskOK ? T.call : T.put;
    const posColor = positionOK ? T.call : T.put;

    // 刻度线（5% / 10% / 30%）
    const tick = (pctX, label, subLabel) => `<text x="${leftPad + (pctX/100)*plotW}" y="${H-6}" font-size="9" fill="${T.axis}" text-anchor="middle" font-family="serif">${label}</text>`;

    const svg = `
      <svg class="greek-svg-lg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
        <!-- 条 1: 单笔风险 -->
        <text x="${leftPad-10}" y="${topPad+18}" font-size="12" fill="var(--text-secondary)" text-anchor="end" font-family="serif">单笔风险</text>
        <rect x="${leftPad}" y="${topPad}" width="${plotW}" height="${barH}" fill="var(--bg-tertiary)" rx="4"/>
        <rect x="${leftPad}" y="${topPad}" width="${riskBarW}" height="${barH}" fill="${riskColor}" rx="4"/>
        <text x="${leftPad+riskBarW+6}" y="${topPad+barH-8}" font-size="11" fill="${riskColor}" font-weight="700" font-family="serif">${actualRiskPct.toFixed(2)}%</text>
        <!-- 2% 红线 -->
        <line x1="${riskLimitX}" y1="${topPad-4}" x2="${riskLimitX}" y2="${topPad+barH+4}" stroke="${T.put}" stroke-width="2" stroke-dasharray="3 2"/>
        <text x="${riskLimitX}" y="${topPad-7}" font-size="9" fill="${T.put}" text-anchor="middle" font-family="serif">2% 红线</text>

        <!-- 条 2: 仓位占比 -->
        <text x="${leftPad-10}" y="${topPad+barH+gap+18}" font-size="12" fill="var(--text-secondary)" text-anchor="end" font-family="serif">仓位占比</text>
        <rect x="${leftPad}" y="${topPad+barH+gap}" width="${plotW}" height="${barH}" fill="var(--bg-tertiary)" rx="4"/>
        <rect x="${leftPad}" y="${topPad+barH+gap}" width="${posBarW}" height="${barH}" fill="${posColor}" rx="4"/>
        <text x="${leftPad+posBarW+6}" y="${topPad+barH+gap+barH-8}" font-size="11" fill="${posColor}" font-weight="700" font-family="serif">${positionRatio.toFixed(1)}%</text>
        <!-- 30% 红线 -->
        <line x1="${posLimitX}" y1="${topPad+barH+gap-4}" x2="${posLimitX}" y2="${topPad+barH+gap+barH+4}" stroke="${T.put}" stroke-width="2" stroke-dasharray="3 2"/>
        <text x="${posLimitX}" y="${topPad+barH+gap-7}" font-size="9" fill="${T.put}" text-anchor="middle" font-family="serif">30% 红线</text>

        <!-- 刻度 -->
        ${tick(5, '5%', '')}
        ${tick(25, '25%', '')}
        ${tick(50, '50%', '')}
      </svg>
    `;

    out.innerHTML = `
      <div class="payoff-stats" style="grid-template-columns: repeat(4,1fr); margin-bottom: 16px;">
        <div class="stat-item">
          <span class="stat-label">单笔风险预算</span>
          <span class="stat-value" style="color: var(--accent-primary)">${fmt(riskBudget)}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">可交易张数</span>
          <span class="stat-value" style="color: ${actualContracts > 0 ? 'var(--accent-call)' : 'var(--accent-put)'}">${actualContracts} 张</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">本笔实际风险</span>
          <span class="stat-value">${fmt(actualCost)}</span>
        </div>
        <div class="stat-item">
          <span class="stat-label">实际风险比例</span>
          <span class="stat-value" style="color: ${statusColor}">${actualRiskPct.toFixed(2)}%</span>
        </div>
      </div>
      ${svg}
      <div style="margin-top: 12px; padding: 12px 16px; background: ${status === 'safe' ? 'rgba(90,140,90,0.1)' : 'rgba(184,89,89,0.1)'}; border-left: 4px solid ${statusColor}; border-radius: 0 8px 8px 0; font-size: 13px; color: var(--text-primary);">
        <strong style="color: ${statusColor}">${statusText}</strong>
        ${actualContracts === 0 ? '<br>⚠ 单笔预算不够买 1 张。考虑：选更便宜的合约（更虚值）、攒大账户、或用 CSP（接货逻辑）。' : ''}
      </div>
      <div style="margin-top: 10px; font-size: 12px; color: var(--text-muted); line-height: 1.7;">
        <strong>计算公式：</strong>可交易张数 = ⌊(账户 × 风险%) ÷ 单张最大亏损⌋<br>
        买方：单张最大亏损 = 权利金 × 100；卖方/价差：单张最大亏损 = 最坏亏损（非权利金）<br>
        红线：单笔 ≤ 2%、期权总仓位 ≤ 30%、现金 ≥ 50%
      </div>
    `;
  }

  function renderControls() {
    const ctrl = document.getElementById(ctrlId);
    if (!ctrl) return;
    ctrl.innerHTML = `
      <div class="greeks-controls" style="margin-top: 20px;">
        <div class="control-row">
          <label>账户总值: <span id="pos-account-val">$${account.toLocaleString()}</span></label>
          <input type="range" id="pos-account" min="2000" max="500000" step="1000" value="${account}">
        </div>
        <div class="control-row">
          <label>单笔风险比例: <span id="pos-riskpct-val">${riskPct}%</span></label>
          <input type="range" id="pos-riskpct" min="0.5" max="5" step="0.1" value="${riskPct}">
        </div>
        <div class="control-row">
          <label>单张最大亏损: <span id="pos-percost-val">$${perCost}</span></label>
          <input type="range" id="pos-percost" min="50" max="5000" step="50" value="${perCost}">
        </div>
        <div class="control-row" style="grid-template-columns: 1fr; gap:8px;">
          <label style="font-size:12px; color:var(--text-muted)">说明：买方填权利金×100（如权利金$3填$300）；卖方/价差填最坏亏损（如Iron Condor行权价差$5净收$1.5填$350）</label>
          <div class="btn-group" id="pos-presets">
            <button class="btn-secondary" data-pc="150">买Call 权利金$1.5</button>
            <button class="btn-secondary" data-pc="300">买Call 权利金$3</button>
            <button class="btn-secondary" data-pc="500">买Call 权利金$5</button>
            <button class="btn-secondary" data-pc="350">价差 最坏亏$350</button>
            <button class="btn-secondary" data-pc="9800">裸卖Put(禁)</button>
          </div>
        </div>
      </div>
    `;

    const acctEl = document.getElementById('pos-account');
    const riskEl = document.getElementById('pos-riskpct');
    const costEl = document.getElementById('pos-percost');

    acctEl.addEventListener('input', (e) => {
      account = parseFloat(e.target.value);
      document.getElementById('pos-account-val').textContent = '$' + account.toLocaleString();
      renderOutput();
    });
    riskEl.addEventListener('input', (e) => {
      riskPct = parseFloat(e.target.value);
      document.getElementById('pos-riskpct-val').textContent = riskPct + '%';
      renderOutput();
    });
    costEl.addEventListener('input', (e) => {
      perCost = parseFloat(e.target.value);
      document.getElementById('pos-percost-val').textContent = '$' + perCost;
      renderOutput();
    });
    // 预设
    document.querySelectorAll('#pos-presets .btn-secondary').forEach(btn => {
      btn.addEventListener('click', () => {
        perCost = parseFloat(btn.dataset.pc);
        costEl.value = perCost;
        document.getElementById('pos-percost-val').textContent = '$' + perCost;
        renderOutput();
      });
    });
  }

  renderOutput();
  renderControls();
}

window.decisionTree = decisionTree;
