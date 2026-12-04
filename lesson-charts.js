/**
 * lesson-charts.js — 美股期权教程章节配图（主题感知 SVG）
 * 根据 chart id / 文件名自动选择图型，运行时渲染，适配明/暗模式。
 */
(function (global) {
  'use strict';

  function theme() {
    const dark = (typeof document !== 'undefined' && document.documentElement
      && document.documentElement.dataset
      && document.documentElement.dataset.theme === 'dark');
    return {
      dark,
      bg: dark ? '#1f1a12' : '#fdfaf2',
      bgSoft: dark ? '#2a2218' : '#f5efe1',
      border: dark ? '#3d3325' : '#d6c9aa',
      text: dark ? '#f0e6d2' : '#2a2419',
      muted: dark ? '#9a8a66' : '#786747',
      secondary: dark ? '#c9b894' : '#5e4f37',
      accent: dark ? '#d4a857' : '#b8763a',
      accent2: dark ? '#e6c896' : '#8b5a2b',
      call: dark ? '#7ab87a' : '#5a8c5a',
      put: dark ? '#d47878' : '#b85959',
      info: dark ? '#6ab8cc' : '#4a7c8c',
      grid: dark ? '#3a3128' : '#e8dcc4',
      zero: dark ? '#6b5e4a' : '#8a7958',
      gold: dark ? '#e8a868' : '#b8763a',
    };
  }

  // ── 分类：filename → kind + params ────────────────────────────────
  function classify(name, caption) {
    const n = String(name || '').replace(/\.png$/i, '');
    const c = String(caption || '');
    const s = n + ' ' + c;

    // Payoff strategies
    if (/Long-Call|Long.?Call收益|买Call/i.test(s) && !/四种|四角色|对比/.test(s))
      return { kind: 'payoff', params: { type: 'call', pos: 'buy', title: 'Long Call 收益图' } };
    if (/Long-Put|Long.?Put收益|买Put/i.test(s) && !/四种|四角色/.test(s))
      return { kind: 'payoff', params: { type: 'put', pos: 'buy', title: 'Long Put 收益图' } };
    if (/四种头寸|四种角色|Call四种|四角色/i.test(s))
      return { kind: 'payoff-grid', params: { title: '四种基本头寸收益图' } };
    if (/CSP收益|Cash.?Secured/i.test(s))
      return { kind: 'payoff', params: { type: 'put', pos: 'sell', title: 'Cash-Secured Put 收益图' } };
    if (/Covered-Call收益|Covered.?Call收益/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'covered-call', title: 'Covered Call 收益图' } };
    if (/Bull-Call|牛市看涨|Bull.?Call/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'bull-call', title: 'Bull Call Spread' } };
    if (/Bear-Put|熊市看跌|Bear.?Put/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'bear-put', title: 'Bear Put Spread' } };
    if (/Calendar收益|日历/i.test(s) && /收益|Calendar/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'calendar', title: 'Calendar Spread 收益图' } };
    if (/Straddle/i.test(s) && !/陷阱|财报前/.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'straddle', title: 'Long Straddle 收益图' } };
    if (/Strangle/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'strangle', title: 'Long Strangle 收益图' } };
    if (/Iron-Condor收益|Iron.?Condor收益/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'iron-condor', title: 'Iron Condor 收益图' } };
    if (/Iron-Condor结构|Iron.?Condor结构/i.test(s))
      return { kind: 'structure', params: { strategy: 'iron-condor', title: 'Iron Condor 四腿结构' } };
    if (/Iron-Butterfly|铁蝶/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'iron-butterfly', title: 'Iron Butterfly 收益图' } };
    if (/Collar收益/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'collar', title: 'Collar 收益图' } };
    if (/Collar结构/i.test(s))
      return { kind: 'structure', params: { strategy: 'collar', title: 'Collar 结构' } };
    if (/Risk-Reversal|风险反转/i.test(s))
      return { kind: 'payoff-strategy', params: { strategy: 'risk-reversal', title: 'Risk Reversal 收益图' } };
    if (/Diagonal/i.test(s))
      return { kind: 'structure', params: { strategy: 'diagonal', title: '对角价差结构' } };
    if (/股票.*Call|买股票 vs 买 Call|同样看涨/i.test(s))
      return { kind: 'payoff-compare', params: { title: '买股票 vs 买 Call' } };
    if (/Covered-Callvs|Covered.?Call.?vs|vs持股/i.test(s))
      return { kind: 'payoff-compare', params: { title: 'Covered Call vs 纯持股', mode: 'cc-vs-hold' } };
    if (/CSPvs|CSP vs 限价/i.test(s))
      return { kind: 'compare-cards', params: { title: 'CSP vs 限价单', left: 'CSP 卖 Put', right: '限价买单', leftItems: ['收权利金', '可能被指派持股', '有时间价值收入'], rightItems: ['不收权利金', '成交才持股', '资金空等'] } };

    // Greeks curves
    if (/Delta曲线/i.test(s))
      return { kind: 'greeks-curve', params: { greek: 'delta', title: 'Call / Put Delta 曲线' } };
    if (/Gamma曲线|Gamma随行权/i.test(s))
      return { kind: 'greeks-curve', params: { greek: 'gamma', title: 'Gamma 曲线（ATM 最大）' } };
    if (/Gamma挤压|Gamma.?Squeeze/i.test(s))
      return { kind: 'concept-flow', params: { title: 'Gamma Squeeze 示意', steps: ['大量买 Call', '做市商对冲买现货', '股价被推高', '更多 Call 买入', '螺旋加速'] } };
    if (/Theta随到期|Theta衰减曲线|时间价值衰减曲线/i.test(s))
      return { kind: 'theta-decay', params: { title: '时间价值 / Theta 衰减曲线' } };
    if (/买卖方Theta|买方 vs 卖方/i.test(s) && /Theta/i.test(s))
      return { kind: 'compare-cards', params: { title: '买方 vs 卖方 Theta', left: '买方（负 Theta）', right: '卖方（正 Theta）', leftItems: ['每天付「租金」', '时间站在对面', '到期归零风险'], rightItems: ['每天收「租金」', '时间是朋友', '需承担方向风险'] } };
    if (/不同行权价衰减|平值 vs 实值/i.test(s))
      return { kind: 'theta-decay', params: { title: 'ATM / ITM / OTM 衰减对比', multi: true } };
    if (/Vega随行权/i.test(s))
      return { kind: 'greeks-curve', params: { greek: 'vega', title: 'Vega 随行权价（ATM 最大）' } };
    if (/Vega随到期/i.test(s))
      return { kind: 'greeks-curve', params: { greek: 'vega-time', title: 'Vega 随到期日（长期更大）' } };
    if (/Rho/i.test(s))
      return { kind: 'compare-cards', params: { title: 'Rho 对 Call / Put', left: 'Call · Rho > 0', right: 'Put · Rho < 0', leftItems: ['利率↑ → Call 更贵', '远期成本上升', '实战影响通常较小'], rightItems: ['利率↑ → Put 更便宜', '影响弱于 Vega/Theta', '长周期 LEAPS 才明显'] } };
    if (/Delta中性/i.test(s))
      return { kind: 'concept-boxes', params: { title: 'Delta 中性构造', boxes: ['持有期权组合', '计算净 Delta', '反向股票对冲', '净 Delta ≈ 0', '动态再平衡'] } };
    if (/动态对冲/i.test(s))
      return { kind: 'timeline', params: { title: '动态对冲频率与成本', items: ['低频：成本低、漂移大', '中频：平衡点', '高频：贴合好、摩擦高'] } };
    if (/四维风险|Greeks看板/i.test(s))
      return { kind: 'greeks-dashboard', params: { title: '四维风险同框（Δ Γ Θ ν）' } };
    if (/Delta三重/i.test(s))
      return { kind: 'concept-boxes', params: { title: 'Delta 三重含义', boxes: ['价格敏感度', '近似到期实值概率', '对冲比率（股数）'] } };

    // IV / vol
    if (/波动率微笑|经典波动率微笑/i.test(s))
      return { kind: 'iv-smile', params: { title: '波动率微笑（U 形）', mode: 'smile' } };
    if (/波动率偏斜|下行倾斜|偏斜/i.test(s))
      return { kind: 'iv-smile', params: { title: '股票波动率偏斜（Skew）', mode: 'skew' } };
    if (/IV温度计/i.test(s))
      return { kind: 'thermometer', params: { title: 'IV 温度计', low: 'IV 便宜 · 宜买', mid: '中性', high: 'IV 贵 · 宜卖' } };
    if (/IV-Rank|IV Rank|IV.?Percentile/i.test(s))
      return { kind: 'iv-rank', params: { title: 'IV Rank / IV Percentile 示意' } };
    if (/HV与IV|HV.?vs.?IV|HV 与 IV/i.test(s))
      return { kind: 'dual-line', params: { title: 'HV 与 IV 同框', a: 'HV（已实现）', b: 'IV（隐含）' } };
    if (/IV-Premium|IV Premium/i.test(s))
      return { kind: 'concept-boxes', params: { title: 'IV Premium 三种形态', boxes: ['IV > HV：期权偏贵', 'IV ≈ HV：公允区', 'IV < HV：期权偏便宜'] } };
    if (/财报前后IV|IV随时间|IV走势/i.test(s))
      return { kind: 'iv-crush-chart', params: { title: '财报前后 IV 走势' } };
    if (/IV-Crush|IV Crush盈亏/i.test(s))
      return { kind: 'compare-cards', params: { title: 'IV Crush 盈亏拆解', left: '方向对了', right: '仍可能亏', leftItems: ['标的涨/跌如预期', '内在价值增加'], rightItems: ['IV 崩塌抹掉权利金', 'Theta 加速', '净结果仍可能为负'] } };

    // Concept / structure
    if (/保险与定金|保险 vs 定金/i.test(s))
      return { kind: 'compare-cards', params: { title: '保险 vs 定金（两个比喻）', left: '保险 ≈ Put', right: '定金 ≈ Call', leftItems: ['付小钱买保护', '出事获赔', '保险公司 = 卖方'], rightItems: ['付定金锁买权', '涨了划算', '可不执行'] } };
    if (/权利义务|权利与义务/i.test(s))
      return { kind: 'matrix-2x2', params: { title: '权利与义务矩阵', tl: '买 Call\n有权买', tr: '卖 Call\n有义务卖', bl: '买 Put\n有权卖', br: '卖 Put\n有义务买' } };
    if (/权利金分解|权利金拆解/i.test(s))
      return { kind: 'premium-split', params: { title: '权利金 = 内在价值 + 时间价值' } };
    if (/ITM-ATM-OTM|ITM\/ATM\/OTM|虚实值/i.test(s))
      return { kind: 'moneyness', params: { title: 'ITM / ATM / OTM 分布' } };
    if (/期权vs股票|期权 vs 股票/i.test(s))
      return { kind: 'compare-cards', params: { title: '期权 vs 股票', left: '股票', right: '期权', leftItems: ['无到期日', '无时间损耗', '资金占用大', '亏损可达本金'], rightItems: ['有到期日', 'Theta 损耗', '杠杆高', '买方亏损有限'] } };
    if (/权限等级|金字塔/i.test(s))
      return { kind: 'pyramid', params: { title: '期权权限等级', levels: ['Level 4 · 裸卖期权', 'Level 3 · 价差/组合', 'Level 2 · 卖备兑 / CSP', 'Level 1 · 买期权'] } };
    if (/期权链|下单界面|截图标注/i.test(s))
      return { kind: 'option-chain', params: { title: '期权链关键字段标注' } };
    if (/六大因素|影响方向/i.test(s))
      return { kind: 'factor-table', params: { title: '价格六大因素影响方向' } };
    if (/BS模型|输入输出/i.test(s))
      return { kind: 'io-diagram', params: { title: 'BS 模型：输入 → 输出', inputs: ['S 现价', 'K 行权价', 'T 到期', 'σ 波动率', 'r 利率'], outputs: ['理论价', 'Delta', 'Gamma', 'Theta', 'Vega'] } };
    if (/BS与实际|理论价 vs/i.test(s))
      return { kind: 'dual-line', params: { title: 'BS 理论价 vs 市场价格', a: 'BS 理论', b: '市场实际' } };

    // Position / risk
    if (/散户亏损|亏损归因/i.test(s))
      return { kind: 'bar-chart', params: { title: '散户期权亏损归因（示意）', bars: [{ l: '仓位过大', v: 35 }, { l: '不止损', v: 25 }, { l: '逆势摊平', v: 18 }, { l: '不懂 IV', v: 12 }, { l: '其他', v: 10 }] } };
    if (/仓位与爆仓|总仓位与爆仓/i.test(s))
      return { kind: 'curve-risk', params: { title: '仓位大小与爆仓风险' } };
    if (/账户资金分配|资金分配/i.test(s))
      return { kind: 'pie', params: { title: '账户资金分配建议', slices: [{ l: '现金/防守 40%', v: 40, c: 'info' }, { l: '核心持仓 35%', v: 35, c: 'call' }, { l: '期权 20%', v: 20, c: 'accent' }, { l: '实验 5%', v: 5, c: 'put' }] } };
    if (/单笔风险计算|风险计算流程/i.test(s))
      return { kind: 'concept-flow', params: { title: '单笔风险计算流程', steps: ['账户净值', '× 1–2% 风险', '÷ 单张最大亏损', '= 可开张数'] } };
    if (/不同账户规模|仓位示例|仓位表/i.test(s) && /账户|规模|示例|模板|老李/.test(s))
      return { kind: 'table-visual', params: { title: '不同账户规模仓位示例', headers: ['账户', '单笔风险 1%', '买方约可开', '卖方需保证金'], rows: [['$10k', '$100', '1–2 张', '慎做'], ['$50k', '$500', '3–5 张', '有限价差'], ['$200k', '$2k', '10+ 张', '可系统化']] } };
    if (/买卖方仓位|仓位逻辑对比/i.test(s))
      return { kind: 'compare-cards', params: { title: '买方 vs 卖方仓位逻辑', left: '买方', right: '卖方', leftItems: ['风险 = 权利金', '按支付额算仓位', '亏完为止'], rightItems: ['风险 = 最坏情况', '按保证金/名义算', '不可按权利金梭哈'] } };
    if (/卖方最坏|最坏亏损/i.test(s))
      return { kind: 'payoff', params: { type: 'put', pos: 'sell', title: '卖方最坏情况示意（卖 Put）' } };
    if (/风险预算|Buying.?Power|Buying-Power/i.test(s))
      return { kind: 'compare-cards', params: { title: '风险预算 vs Buying Power', left: '正确：风险预算', right: '错误：盯 BP', leftItems: ['按最大亏损设限', '组合相关性', '预留跳空缓冲'], rightItems: ['BP 够 ≠ 风险可控', '卖方易过度开仓', '连环强平风险'] } };
    if (/金字塔加仓/i.test(s))
      return { kind: 'pyramid', params: { title: '金字塔加仓法', levels: ['第 3 笔 · 最小', '第 2 笔 · 中等', '第 1 笔 · 最大底仓'], invert: true } };
    if (/摊平vs|摊平 vs|顺势加仓/i.test(s))
      return { kind: 'compare-cards', params: { title: '摊平 vs 顺势加仓', left: '摊平（危险）', right: '顺势加仓', leftItems: ['亏了加仓摊成本', '可能越亏越大', '情绪驱动'], rightItems: ['赚了才加', '金字塔递减', '规则驱动'] } };
    if (/仓位管理表|老李账户/i.test(s))
      return { kind: 'table-visual', params: { title: '仓位管理表示意', headers: ['标的', '策略', '张数', '风险$', '占净值'], rows: [['AAPL', 'CSP', '2', '400', '0.8%'], ['NVDA', 'Long Call', '1', '350', '0.7%'], ['SPY', 'IC', '1', '300', '0.6%'], ['合计', '—', '—', '1050', '2.1%']] } };

    // Stop loss / risk
    if (/期权vs股票止损|期权 vs 股票止损/i.test(s))
      return { kind: 'compare-cards', params: { title: '期权 vs 股票止损', left: '股票', right: '期权', leftItems: ['可设价格止损', '可扛过波动', '时间不衰减'], rightItems: ['权利金可归零', '硬扛 = 等死', '时间+IV 双杀'] } };
    if (/硬扛代价|不止损代价/i.test(s))
      return { kind: 'curve-risk', params: { title: '硬扛 / 不止损的代价曲线', mode: 'decay' } };
    if (/四种止损/i.test(s))
      return { kind: 'concept-boxes', params: { title: '四种止损法', boxes: ['价格止损', 'Delta 止损', '时间止损', '技术位止损'] } };
    if (/止损位设定/i.test(s))
      return { kind: 'concept-flow', params: { title: '止损位设定流程', steps: ['入场价', '最大可亏 %', '映射权利金', '写入交易计划'] } };
    if (/卖方风险等级/i.test(s))
      return { kind: 'pyramid', params: { title: '卖方策略风险等级', levels: ['裸卖 Call · 最高', '裸卖 Put', '信用价差', '铁鹰 / 铁蝶 · 有限'] } };
    if (/保护机制/i.test(s))
      return { kind: 'concept-boxes', params: { title: '三道保护机制', boxes: ['硬止损单', '对冲腿封顶', '远离财报日'] } };
    if (/虚值归零/i.test(s))
      return { kind: 'bar-chart', params: { title: '虚值期权到期归零概率（示意）', bars: [{ l: '深 OTM', v: 90 }, { l: 'OTM', v: 70 }, { l: 'ATM', v: 50 }, { l: 'ITM', v: 25 }] } };
    if (/致命错误|错误与对策|错误Top/i.test(s))
      return { kind: 'ranked-list', params: { title: '五大致命错误', items: ['重仓梭哈', '亏损摊平', '死扛不止损', '裸卖无限风险', '无视 IV / 财报'] } };

    // Earnings
    if (/财报前Straddle|Straddle陷阱|双向收割/i.test(s))
      return { kind: 'iv-crush-chart', params: { title: '财报前 Straddle 双向收割', mode: 'trap' } };
    if (/四象限|策略矩阵|市场环境矩阵/i.test(s))
      return { kind: 'matrix-2x2', params: { title: '方向 × 波动率 四象限', tl: '看涨 + IV 低\n买 Call / 牛价差', tr: '看涨 + IV 高\n卖 Put / CC', bl: '看跌 + IV 低\n买 Put / 熊价差', br: '看跌 + IV 高\n买保护 / 谨慎' } };
    if (/各策略风险收益|策略选择总表|策略速查|策略决策/i.test(s))
      return { kind: 'table-visual', params: { title: '策略速查（方向 × IV）', headers: ['场景', '优先策略', '避免'], rows: [['温和看涨', '牛价差 / CSP', '裸买远月'], ['大涨预期', 'Long Call', '卖 Call'], ['震荡高 IV', 'Iron Condor', 'Long Straddle'], ['财报前', '观望 / 卖波动', '买跨式赌方向']] } };
    if (/财报时间轴|时间轴/i.test(s))
      return { kind: 'timeline', params: { title: '财报季时间轴', items: ['T-14 观察 IV', 'T-7 降仓', 'T-1 禁开仓', 'T 日财报', 'T+1 再评估'] } };
    if (/盘后流动性|宽价差/i.test(s))
      return { kind: 'compare-cards', params: { title: '盘中 vs 盘后流动性', left: '盘中', right: '盘后 / 夜盘', leftItems: ['价差窄', '成交活跃', '报价可靠'], rightItems: ['买卖价差极宽', '滑点大', '易被「剪羊毛」'] } };
    if (/财报仓位|仓位递减/i.test(s))
      return { kind: 'table-visual', params: { title: '财报仓位递减表', headers: ['时点', '建议仓位', '动作'], rows: [['T-10', '正常 100%', '正常交易'], ['T-5', '≤ 50%', '减方向仓'], ['T-1', '≤ 20%', '只留对冲'], ['T 日', '观望', '不开新仓']] } };
    if (/跳空风险/i.test(s))
      return { kind: 'curve-risk', params: { title: '财报跳空风险示意', mode: 'gap' } };
    if (/赚钱案例|血亏案例/i.test(s))
      return { kind: 'compare-cards', params: { title: /血亏/.test(s) ? '血亏案例共同点' : '赚钱案例共同点', left: /血亏/.test(s) ? '共同错误' : '共同做法', right: /血亏/.test(s) ? '后果' : '结果', leftItems: /血亏/.test(s) ? ['仓位过重', '赌财报方向', '不设止损'] : ['仓位克制', '卖高 IV / 买低 IV', '有退出规则'], rightItems: /血亏/.test(s) ? ['单笔重创', '连环失误', '心态崩溃'] : ['小亏可承受', '正期望累积', '可复制'] } };

    // Roll / rescue
    if (/Roll示意图|Roll 的操作|Roll示意/i.test(s) && !/成本|越Roll|决策/.test(s))
      return { kind: 'roll-diagram', params: { title: 'Roll 操作示意' } };
    if (/Roll决策|自救决策|决策树|决策流程|Put被套处理/i.test(s))
      return { kind: 'decision-tree', params: { title: '决策树（示意）', nodes: ['评估：时间 / 方向 / 成本', '止损离场', 'Roll 换月', '转股 / 对冲', '持有观察'] } };
    if (/Roll-out|买方Roll|买方展期/i.test(s))
      return { kind: 'roll-diagram', params: { title: '买方 Roll Out（换更远月）', mode: 'out' } };
    if (/展期成本|越Roll越深|成本累积/i.test(s))
      return { kind: 'curve-risk', params: { title: '展期成本累积 / 越 Roll 越深', mode: 'roll-cost' } };
    if (/Roll-down|down-out|down and out/i.test(s))
      return { kind: 'roll-diagram', params: { title: 'Roll Down and Out', mode: 'down-out' } };
    if (/Covered-Call-Roll|CC.?Roll|价差展期/i.test(s))
      return { kind: 'roll-diagram', params: { title: 'Covered Call / 价差展期', mode: 'cc' } };
    if (/时间换空间|慢性自杀/i.test(s))
      return { kind: 'compare-cards', params: { title: '时间换空间的边界', left: '合理展期', right: '慢性自杀', leftItems: ['趋势未破', '成本可控', '有明确失效条件'], rightItems: ['反复 Roll 加成本', '方向持续错误', '小亏滚成大坑'] } };
    if (/四种处理方式/i.test(s))
      return { kind: 'concept-boxes', params: { title: '四种处理方式', boxes: ['止损', '展期', '对冲', '转持仓'] } };

    // System / tools
    if (/交易系统五要素/i.test(s))
      return { kind: 'concept-boxes', params: { title: '交易系统五要素', boxes: ['市场过滤', '入场规则', '出场规则', '仓位算法', '复盘迭代'] } };
    if (/系统化流程|系统化交易/i.test(s))
      return { kind: 'concept-flow', params: { title: '系统化交易流程', steps: ['扫描', '筛选', '下单', '管理', '复盘'] } };
    if (/交易日志|复盘统计/i.test(s))
      return { kind: 'table-visual', params: { title: '交易日志 / 复盘表示意', headers: ['日期', '策略', 'R 倍数', '备注'], rows: [['03-01', 'CSP', '+0.4R', 'IV 高'], ['03-05', 'LC', '−1R', '止损'], ['03-12', 'IC', '+0.6R', '区间']] } };
    if (/胜率vs|胜率 vs|期望值/i.test(s))
      return { kind: 'expectancy', params: { title: '胜率 vs 期望值' } };
    if (/盈亏比/i.test(s))
      return { kind: 'expectancy', params: { title: '盈亏比示意', mode: 'rr' } };
    if (/情绪陷阱|情绪与决策/i.test(s))
      return { kind: 'concept-boxes', params: { title: '情绪与决策', boxes: ['FOMO 追高', '亏损报复单', '盈利提早跑'] } };
    if (/工具分类|数据源对比|进阶资源/i.test(s))
      return { kind: 'concept-boxes', params: { title: '工具 / 数据源分类', boxes: ['行情与链', 'IV 分析', '策略可视化', '券商执行', '税务记录'] } };
    if (/券商对比|权限与费用/i.test(s))
      return { kind: 'table-visual', params: { title: '券商对比示意', headers: ['维度', '关注点'], rows: [['佣金', '每股/每张费用'], ['权限', 'Level 1–4'], ['保证金', '组合保证金'], ['工具', 'TOS / 链分析'], ['出入金', '时效与限制']] } };
    if (/税务分类|Wash/i.test(s))
      return { kind: 'concept-boxes', params: { title: '期权税务要点（示意）', boxes: ['短期 vs 长期', '1256 合约', 'Wash Sale', '记录每笔成交'] } };
    if (/学习路径/i.test(s))
      return { kind: 'timeline', params: { title: '期权学习路径', items: ['基础概念', '定价与 Greeks', '单腿策略', '价差组合', '仓位与风控', '财报与展期'] } };

    // generic fallback by keywords
    if (/收益图|Payoff|盈亏/i.test(s))
      return { kind: 'payoff', params: { type: 'call', pos: 'buy', title: cleanTitle(n) } };
    if (/流程|决策/i.test(s))
      return { kind: 'concept-flow', params: { title: cleanTitle(n), steps: ['识别问题', '评估选项', '执行规则', '复盘修正'] } };
    if (/对比|vs|VS/i.test(s))
      return { kind: 'compare-cards', params: { title: cleanTitle(n), left: 'A', right: 'B', leftItems: ['特点一', '特点二', '特点三'], rightItems: ['对照一', '对照二', '对照三'] } };
    if (/表|矩阵|速查/i.test(s))
      return { kind: 'table-visual', params: { title: cleanTitle(n), headers: ['项目', '说明'], rows: [['核心', '见图内要点'], ['注意', '结合正文案例'], ['下一步', '完成本篇自检']] } };

    return { kind: 'concept-hero', params: { title: cleanTitle(n), caption: c || '见正文讲解' } };
  }

  function cleanTitle(n) {
    return String(n)
      .replace(/^M\d+-\d+-图\d+-/, '')
      .replace(/\.png$/i, '')
      .replace(/-/g, ' ')
      .trim() || '本篇示意图';
  }

  // ── SVG helpers ──────────────────────────────────────────────────
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgWrap(w, h, inner, T) {
    return `<svg viewBox="0 0 ${w} ${h}" class="lesson-chart-svg" xmlns="http://www.w3.org/2000/svg" role="img">
      <rect width="${w}" height="${h}" rx="10" fill="${T.bg}" stroke="${T.border}" stroke-width="1"/>
      ${inner}
    </svg>`;
  }

  function titleText(x, y, text, T, opts) {
    const size = (opts && opts.size) || 15;
    const anchor = (opts && opts.anchor) || 'middle';
    return `<text x="${x}" y="${y}" fill="${T.text}" font-size="${size}" font-weight="700" text-anchor="${anchor}" font-family="system-ui,sans-serif">${esc(text)}</text>`;
  }

  function multiLine(x, y, text, T, opts) {
    const lines = String(text).split('\n');
    const size = (opts && opts.size) || 12;
    const anchor = (opts && opts.anchor) || 'middle';
    const gap = (opts && opts.gap) || 16;
    return lines.map((ln, i) =>
      `<text x="${x}" y="${y + i * gap}" fill="${(opts && opts.fill) || T.text}" font-size="${size}" text-anchor="${anchor}" font-family="system-ui,sans-serif">${esc(ln)}</text>`
    ).join('');
  }

  // axis chart frame
  function axes(pad, w, h, T) {
    const x0 = pad.l, y0 = h - pad.b, x1 = w - pad.r, y1 = pad.t;
    const midY = (y0 + y1) / 2;
    return `
      <line x1="${x0}" y1="${midY}" x2="${x1}" y2="${midY}" stroke="${T.zero}" stroke-width="1.2"/>
      <line x1="${x0}" y1="${y1}" x2="${x0}" y2="${y0}" stroke="${T.grid}" stroke-width="1"/>
      <text x="${x1}" y="${midY - 6}" fill="${T.muted}" font-size="10" text-anchor="end">标的价格 →</text>
      <text x="${x0 + 4}" y="${y1 + 12}" fill="${T.muted}" font-size="10">盈亏</text>
    `;
  }

  function payoffPath(type, pos, strike, premium, minP, maxP, xScale, yScale) {
    const pts = [];
    for (let i = 0; i <= 80; i++) {
      const p = minP + (maxP - minP) * (i / 80);
      let intrinsic = type === 'call' ? Math.max(p - strike, 0) : Math.max(strike - p, 0);
      let pnl = pos === 'buy' ? intrinsic - premium : premium - intrinsic;
      pts.push([xScale(p), yScale(pnl)]);
    }
    return pts.map((pt, i) => (i === 0 ? 'M' : 'L') + pt[0].toFixed(1) + ',' + pt[1].toFixed(1)).join(' ');
  }

  function renderPayoff(params, T) {
    const w = 720, h = 340;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    const type = params.type || 'call';
    const pos = params.pos || 'buy';
    const strike = 100, premium = 5;
    const minP = 70, maxP = 130;
    const xScale = (p) => pad.l + ((p - minP) / (maxP - minP)) * (w - pad.l - pad.r);
    const yScale = (pnl) => {
      const range = 25;
      const mid = pad.t + (h - pad.t - pad.b) / 2;
      return mid - (pnl / range) * ((h - pad.t - pad.b) / 2);
    };
    const d = payoffPath(type, pos, strike, premium, minP, maxP, xScale, yScale);
    const color = pos === 'buy' ? T.call : T.put;
    const be = type === 'call'
      ? (pos === 'buy' ? strike + premium : strike - premium)
      : (pos === 'buy' ? strike - premium : strike + premium);
    const label = (pos === 'buy' ? 'Long ' : 'Short ') + (type === 'call' ? 'Call' : 'Put');
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title || label, T)}
      ${axes(pad, w, h, T)}
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.8"/>
      <line x1="${xScale(strike)}" y1="${pad.t}" x2="${xScale(strike)}" y2="${h - pad.b}" stroke="${T.accent}" stroke-dasharray="4,3" stroke-width="1.2"/>
      <text x="${xScale(strike)}" y="${h - pad.b + 16}" fill="${T.accent}" font-size="11" text-anchor="middle">K=${strike}</text>
      <circle cx="${xScale(be)}" cy="${yScale(0)}" r="4" fill="${T.gold}"/>
      <text x="${xScale(be)}" y="${yScale(0) - 10}" fill="${T.gold}" font-size="11" text-anchor="middle">BE ${be}</text>
      <text x="${w - pad.r}" y="${pad.t + 14}" fill="${color}" font-size="12" text-anchor="end" font-weight="600">${label}</text>
    `, T);
  }

  function renderPayoffGrid(params, T) {
    const w = 720, h = 420;
    const configs = [
      { type: 'call', pos: 'buy', title: 'Long Call' },
      { type: 'call', pos: 'sell', title: 'Short Call' },
      { type: 'put', pos: 'buy', title: 'Long Put' },
      { type: 'put', pos: 'sell', title: 'Short Put' },
    ];
    const cellW = 340, cellH = 170;
    const strike = 100, premium = 5, minP = 70, maxP = 130;
    let cells = '';
    configs.forEach((cfg, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const ox = 20 + col * (cellW + 20);
      const oy = 44 + row * (cellH + 16);
      const pad = { t: 28, r: 12, b: 22, l: 28 };
      const xScale = (p) => ox + pad.l + ((p - minP) / (maxP - minP)) * (cellW - pad.l - pad.r);
      const yScale = (pnl) => {
        const mid = oy + pad.t + (cellH - pad.t - pad.b) / 2;
        return mid - (pnl / 22) * ((cellH - pad.t - pad.b) / 2);
      };
      const d = payoffPath(cfg.type, cfg.pos, strike, premium, minP, maxP, xScale, yScale);
      const color = cfg.pos === 'buy' ? T.call : T.put;
      cells += `
        <rect x="${ox}" y="${oy}" width="${cellW}" height="${cellH}" rx="8" fill="${T.bgSoft}" stroke="${T.border}"/>
        <text x="${ox + cellW / 2}" y="${oy + 18}" fill="${T.text}" font-size="12" font-weight="700" text-anchor="middle">${cfg.title}</text>
        <line x1="${ox + pad.l}" y1="${yScale(0)}" x2="${ox + cellW - pad.r}" y2="${yScale(0)}" stroke="${T.zero}" stroke-width="1"/>
        <path d="${d}" fill="none" stroke="${color}" stroke-width="2.2"/>
      `;
    });
    return svgWrap(w, h, `${titleText(w / 2, 26, params.title || '四种基本头寸', T)}${cells}`, T);
  }

  function strategyPayoff(strategy, price, spot, k1, k2, k3, k4, prem) {
    // simplified payoff at expiry
    switch (strategy) {
      case 'covered-call': {
        const stock = price - spot;
        const call = prem - Math.max(price - k1, 0);
        return stock + call;
      }
      case 'bull-call': {
        return Math.max(price - k1, 0) - Math.max(price - k2, 0) - prem;
      }
      case 'bear-put': {
        return Math.max(k2 - price, 0) - Math.max(k1 - price, 0) - prem;
      }
      case 'straddle': {
        return Math.max(price - k1, 0) + Math.max(k1 - price, 0) - prem;
      }
      case 'strangle': {
        return Math.max(price - k2, 0) + Math.max(k1 - price, 0) - prem;
      }
      case 'iron-condor': {
        // sell put k1, buy put k0; sell call k2, buy call k3 — net credit
        const putSpread = Math.min(Math.max(k1 - price, 0), k1 - (k1 - 10)) ; // simplified
        // net credit prem; max loss width-credit
        const shortPut = prem * 0.5 - Math.max(k1 - price, 0) + Math.max((k1 - 10) - price, 0);
        const shortCall = prem * 0.5 - Math.max(price - k2, 0) + Math.max(price - (k2 + 10), 0);
        return shortPut + shortCall;
      }
      case 'iron-butterfly': {
        return prem - Math.abs(price - k1) + Math.max(Math.abs(price - k1) - 10, 0) * 0; // tent
        // better:
      }
      case 'collar': {
        const stock = price - spot;
        const put = Math.max(k1 - price, 0) - 2;
        const call = 2 - Math.max(price - k2, 0);
        return stock + put + call;
      }
      case 'risk-reversal': {
        // long call short put
        return Math.max(price - k2, 0) - Math.max(k1 - price, 0);
      }
      case 'calendar': {
        // approximate hump near ATM
        const x = (price - spot) / 15;
        return 3 * Math.exp(-x * x) - 1.2;
      }
      default:
        return Math.max(price - k1, 0) - prem;
    }
  }

  function ironButterflyPnl(price, k, width, credit) {
    const wing = Math.max(price - (k + width), 0) + Math.max((k - width) - price, 0);
    const body = Math.abs(price - k);
    // short ATM straddle + long wings
    return credit - body + wing;
  }

  function ironCondorPnl(price, putK, callK, width, credit) {
    const putLoss = Math.max(Math.min(putK - price, width), 0);
    const callLoss = Math.max(Math.min(price - callK, width), 0);
    return credit - putLoss - callLoss;
  }

  function renderPayoffStrategy(params, T) {
    const w = 720, h = 340;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    const strategy = params.strategy || 'bull-call';
    const spot = 100;
    const minP = 70, maxP = 130;
    const xScale = (p) => pad.l + ((p - minP) / (maxP - minP)) * (w - pad.l - pad.r);
    const samples = [];
    for (let i = 0; i <= 100; i++) {
      const p = minP + (maxP - minP) * (i / 100);
      let pnl;
      if (strategy === 'iron-condor') pnl = ironCondorPnl(p, 90, 110, 10, 2.5);
      else if (strategy === 'iron-butterfly') pnl = ironButterflyPnl(p, 100, 10, 4);
      else if (strategy === 'straddle') pnl = Math.max(p - 100, 0) + Math.max(100 - p, 0) - 8;
      else if (strategy === 'strangle') pnl = Math.max(p - 110, 0) + Math.max(90 - p, 0) - 4;
      else if (strategy === 'bull-call') pnl = Math.max(p - 95, 0) - Math.max(p - 105, 0) - 3;
      else if (strategy === 'bear-put') pnl = Math.max(105 - p, 0) - Math.max(95 - p, 0) - 3;
      else if (strategy === 'covered-call') pnl = (p - spot) + (3 - Math.max(p - 108, 0));
      else if (strategy === 'collar') pnl = (p - spot) + Math.max(92 - p, 0) - 1.5 + 1.5 - Math.max(p - 108, 0);
      else if (strategy === 'risk-reversal') pnl = Math.max(p - 108, 0) - Math.max(92 - p, 0);
      else if (strategy === 'calendar') {
        const x = (p - spot) / 12;
        pnl = 2.5 * Math.exp(-x * x) - 1;
      } else pnl = strategyPayoff(strategy, p, spot, 95, 105, 110, 115, 3);
      samples.push({ p, pnl });
    }
    const maxAbs = Math.max(8, ...samples.map(s => Math.abs(s.pnl))) * 1.15;
    const yScale = (pnl) => {
      const mid = pad.t + (h - pad.t - pad.b) / 2;
      return mid - (pnl / maxAbs) * ((h - pad.t - pad.b) / 2);
    };
    const d = samples.map((s, i) => (i === 0 ? 'M' : 'L') + xScale(s.p).toFixed(1) + ',' + yScale(s.pnl).toFixed(1)).join(' ');
    const color = T.accent;
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title || strategy, T)}
      ${axes(pad, w, h, T)}
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.8"/>
      <line x1="${xScale(spot)}" y1="${pad.t}" x2="${xScale(spot)}" y2="${h - pad.b}" stroke="${T.info}" stroke-dasharray="3,3"/>
      <text x="${xScale(spot)}" y="${h - pad.b + 16}" fill="${T.info}" font-size="11" text-anchor="middle">现价 ${spot}</text>
    `, T);
  }

  function renderPayoffCompare(params, T) {
    const w = 720, h = 340;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    const minP = 70, maxP = 130, spot = 100;
    const xScale = (p) => pad.l + ((p - minP) / (maxP - minP)) * (w - pad.l - pad.r);
    const yScale = (pnl) => {
      const mid = pad.t + (h - pad.t - pad.b) / 2;
      return mid - (pnl / 30) * ((h - pad.t - pad.b) / 2);
    };
    let d1 = '', d2 = '';
    for (let i = 0; i <= 80; i++) {
      const p = minP + (maxP - minP) * (i / 80);
      let pnlA, pnlB;
      if (params.mode === 'cc-vs-hold') {
        pnlA = p - spot; // hold
        pnlB = (p - spot) + (3 - Math.max(p - 108, 0)); // CC
      } else {
        pnlA = (p - spot); // stock, scale down display as % of notional conceptually
        pnlB = Math.max(p - 100, 0) - 5; // long call
      }
      d1 += (i === 0 ? 'M' : 'L') + xScale(p).toFixed(1) + ',' + yScale(pnlA).toFixed(1) + ' ';
      d2 += (i === 0 ? 'M' : 'L') + xScale(p).toFixed(1) + ',' + yScale(pnlB).toFixed(1) + ' ';
    }
    const labA = params.mode === 'cc-vs-hold' ? '纯持股' : '买股票';
    const labB = params.mode === 'cc-vs-hold' ? 'Covered Call' : '买 Call';
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title || '对比', T)}
      ${axes(pad, w, h, T)}
      <path d="${d1}" fill="none" stroke="${T.info}" stroke-width="2.2" stroke-dasharray="5,3"/>
      <path d="${d2}" fill="none" stroke="${T.accent}" stroke-width="2.6"/>
      <text x="${w - pad.r}" y="${pad.t + 12}" fill="${T.info}" font-size="11" text-anchor="end">${labA}</text>
      <text x="${w - pad.r}" y="${pad.t + 28}" fill="${T.accent}" font-size="11" text-anchor="end">${labB}</text>
    `, T);
  }

  function renderGreeksCurve(params, T) {
    const w = 720, h = 320;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    const greek = params.greek || 'delta';
    const minP = 70, maxP = 130, k = 100;
    const xScale = (p) => pad.l + ((p - minP) / (maxP - minP)) * (w - pad.l - pad.r);
    function normCDF(x) {
      const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
      const sign = x < 0 ? -1 : 1;
      x = Math.abs(x) / Math.SQRT2;
      const t = 1 / (1 + p * x);
      const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
      return 0.5 * (1 + sign * y);
    }
    function normPDF(x) { return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); }
    const t = 0.25, vol = 0.3;
    const ptsCall = [], ptsPut = [], ptsG = [];
    for (let i = 0; i <= 80; i++) {
      const s = minP + (maxP - minP) * (i / 80);
      const d1 = (Math.log(s / k) + (0.02 + 0.5 * vol * vol) * t) / (vol * Math.sqrt(t));
      if (greek === 'delta') {
        ptsCall.push({ s, v: normCDF(d1) });
        ptsPut.push({ s, v: normCDF(d1) - 1 });
      } else if (greek === 'gamma') {
        ptsG.push({ s, v: normPDF(d1) / (s * vol * Math.sqrt(t)) });
      } else if (greek === 'vega') {
        ptsG.push({ s, v: s * normPDF(d1) * Math.sqrt(t) / 100 });
      } else if (greek === 'vega-time') {
        // use x as days
        const days = 7 + (180 - 7) * (i / 80);
        const tt = days / 365;
        const d1t = (Math.log(100 / 100) + (0.02 + 0.5 * vol * vol) * tt) / (vol * Math.sqrt(tt));
        ptsG.push({ s: days, v: 100 * normPDF(d1t) * Math.sqrt(tt) / 100 });
      }
    }
    let pathCall = '', pathPut = '', pathG = '';
    if (greek === 'delta') {
      const yScale = (v) => pad.t + (1 - (v + 1) / 2) * (h - pad.t - pad.b);
      pathCall = ptsCall.map((p, i) => (i === 0 ? 'M' : 'L') + xScale(p.s).toFixed(1) + ',' + yScale(p.v).toFixed(1)).join(' ');
      pathPut = ptsPut.map((p, i) => (i === 0 ? 'M' : 'L') + xScale(p.s).toFixed(1) + ',' + yScale(p.v).toFixed(1)).join(' ');
      return svgWrap(w, h, `
        ${titleText(w / 2, 28, params.title, T)}
        <line x1="${pad.l}" y1="${(pad.t + h - pad.b) / 2 + pad.t / 2}" x2="${w - pad.r}" y2="${pad.t + (h - pad.t - pad.b) / 2}" stroke="${T.zero}" />
        <path d="${pathCall}" fill="none" stroke="${T.call}" stroke-width="2.5"/>
        <path d="${pathPut}" fill="none" stroke="${T.put}" stroke-width="2.5"/>
        <text x="${w - pad.r}" y="${pad.t + 14}" fill="${T.call}" font-size="11" text-anchor="end">Call Δ</text>
        <text x="${w - pad.r}" y="${pad.t + 30}" fill="${T.put}" font-size="11" text-anchor="end">Put Δ</text>
        <text x="${xScale(k)}" y="${h - 12}" fill="${T.accent}" font-size="11" text-anchor="middle">K</text>
      `, T);
    }
    // gamma / vega
    const vals = ptsG.map(p => p.v);
    const maxV = Math.max(...vals) * 1.1 || 1;
    const xS = greek === 'vega-time'
      ? (d) => pad.l + ((d - 7) / (180 - 7)) * (w - pad.l - pad.r)
      : xScale;
    const yScale = (v) => h - pad.b - (v / maxV) * (h - pad.t - pad.b);
    pathG = ptsG.map((p, i) => (i === 0 ? 'M' : 'L') + xS(p.s).toFixed(1) + ',' + yScale(p.v).toFixed(1)).join(' ');
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <line x1="${pad.l}" y1="${h - pad.b}" x2="${w - pad.r}" y2="${h - pad.b}" stroke="${T.grid}"/>
      <line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${h - pad.b}" stroke="${T.grid}"/>
      <path d="${pathG}" fill="none" stroke="${T.accent}" stroke-width="2.6"/>
      <text x="${w / 2}" y="${h - 10}" fill="${T.muted}" font-size="10" text-anchor="middle">${greek === 'vega-time' ? '到期天数 →' : '标的价格 →'}</text>
    `, T);
  }

  function renderThetaDecay(params, T) {
    const w = 720, h = 320;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    const days = 60;
    function series(rate) {
      let d = '';
      for (let i = 0; i <= days; i++) {
        const t = days - i;
        const v = Math.sqrt(Math.max(t, 0.01) / days) * rate;
        const x = pad.l + (i / days) * (w - pad.l - pad.r);
        const y = h - pad.b - v * (h - pad.t - pad.b);
        d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1) + ' ';
      }
      return d;
    }
    if (params.multi) {
      return svgWrap(w, h, `
        ${titleText(w / 2, 28, params.title, T)}
        <path d="${series(0.9)}" fill="none" stroke="${T.accent}" stroke-width="2.4"/>
        <path d="${series(0.55)}" fill="none" stroke="${T.info}" stroke-width="2.2"/>
        <path d="${series(0.3)}" fill="none" stroke="${T.put}" stroke-width="2.2"/>
        <text x="${w - pad.r}" y="${pad.t + 12}" fill="${T.accent}" font-size="11" text-anchor="end">ATM</text>
        <text x="${w - pad.r}" y="${pad.t + 28}" fill="${T.info}" font-size="11" text-anchor="end">ITM</text>
        <text x="${w - pad.r}" y="${pad.t + 44}" fill="${T.put}" font-size="11" text-anchor="end">OTM</text>
        <text x="${w / 2}" y="${h - 10}" fill="${T.muted}" font-size="10" text-anchor="middle">时间推进 → 到期</text>
      `, T);
    }
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <path d="${series(1)}" fill="none" stroke="${T.accent}" stroke-width="2.8"/>
      <text x="${pad.l}" y="${pad.t + 16}" fill="${T.muted}" font-size="11">时间价值</text>
      <text x="${w / 2}" y="${h - 10}" fill="${T.muted}" font-size="10" text-anchor="middle">临近到期加速衰减（√t）</text>
    `, T);
  }

  function renderIvSmile(params, T) {
    const w = 720, h = 320;
    const pad = { t: 48, r: 24, b: 40, l: 56 };
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const x = i / 80;
      const moneyness = 0.8 + x * 0.4; // 0.8–1.2
      let iv;
      if (params.mode === 'skew') {
        iv = 0.22 + 0.18 * Math.pow(1.05 - moneyness, 2) + 0.12 * Math.max(1 - moneyness, 0);
      } else {
        iv = 0.2 + 0.35 * Math.pow(moneyness - 1, 2);
      }
      const px = pad.l + x * (w - pad.l - pad.r);
      const py = h - pad.b - ((iv - 0.15) / 0.35) * (h - pad.t - pad.b);
      d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1) + ' ';
    }
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <line x1="${pad.l}" y1="${h - pad.b}" x2="${w - pad.r}" y2="${h - pad.b}" stroke="${T.grid}"/>
      <path d="${d}" fill="none" stroke="${T.accent}" stroke-width="2.8"/>
      <text x="${w / 2}" y="${h - 10}" fill="${T.muted}" font-size="10" text-anchor="middle">虚值 Put ← ATM → 虚值 Call</text>
      <text x="${pad.l + 4}" y="${pad.t + 14}" fill="${T.muted}" font-size="10">IV</text>
    `, T);
  }

  function renderThermometer(params, T) {
    const w = 720, h = 280;
    const x = 120, y = 60, bw = 480, bh = 36;
    return svgWrap(w, h, `
      ${titleText(w / 2, 32, params.title, T)}
      <defs>
        <linearGradient id="ivGrad" x1="0" x2="1">
          <stop offset="0%" stop-color="${T.call}"/>
          <stop offset="50%" stop-color="${T.gold}"/>
          <stop offset="100%" stop-color="${T.put}"/>
        </linearGradient>
      </defs>
      <rect x="${x}" y="${y + 40}" width="${bw}" height="${bh}" rx="18" fill="url(#ivGrad)" opacity="0.9"/>
      <polygon points="${x + bw * 0.72},${y + 36} ${x + bw * 0.72 - 8},${y + 22} ${x + bw * 0.72 + 8},${y + 22}" fill="${T.text}"/>
      <text x="${x}" y="${y + 100}" fill="${T.call}" font-size="12">${esc(params.low || '低')}</text>
      <text x="${x + bw / 2}" y="${y + 100}" fill="${T.gold}" font-size="12" text-anchor="middle">${esc(params.mid || '中')}</text>
      <text x="${x + bw}" y="${y + 100}" fill="${T.put}" font-size="12" text-anchor="end">${esc(params.high || '高')}</text>
      <text x="${w / 2}" y="${y + 150}" fill="${T.secondary}" font-size="13" text-anchor="middle">IV Rank 高 → 权利金贵，偏向卖方策略</text>
    `, T);
  }

  function renderIvRank(params, T) {
    const w = 720, h = 280;
    return svgWrap(w, h, `
      ${titleText(w / 2, 32, params.title, T)}
      <rect x="80" y="80" width="560" height="18" rx="9" fill="${T.bgSoft}" stroke="${T.border}"/>
      <rect x="80" y="80" width="360" height="18" rx="9" fill="${T.accent}" opacity="0.85"/>
      <circle cx="440" cy="89" r="8" fill="${T.text}"/>
      <text x="80" y="130" fill="${T.muted}" font-size="12">52 周最低 IV</text>
      <text x="640" y="130" fill="${T.muted}" font-size="12" text-anchor="end">52 周最高 IV</text>
      <text x="360" y="170" fill="${T.text}" font-size="14" text-anchor="middle">IV Rank ≈ 当前位置 / 区间宽度</text>
      <text x="360" y="200" fill="${T.secondary}" font-size="12" text-anchor="middle">IV Percentile = 历史上有多少比例的时间 IV 更低</text>
    `, T);
  }

  function renderDualLine(params, T) {
    const w = 720, h = 300;
    const pad = { t: 48, r: 24, b: 36, l: 40 };
    let d1 = '', d2 = '';
    for (let i = 0; i <= 60; i++) {
      const x = pad.l + (i / 60) * (w - pad.l - pad.r);
      const v1 = 0.25 + 0.05 * Math.sin(i / 6) + i * 0.001;
      const v2 = 0.28 + 0.08 * Math.sin(i / 5 + 1) + (i > 45 ? 0.06 : 0);
      const y1 = h - pad.b - (v1 - 0.15) / 0.3 * (h - pad.t - pad.b);
      const y2 = h - pad.b - (v2 - 0.15) / 0.3 * (h - pad.t - pad.b);
      d1 += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y1.toFixed(1) + ' ';
      d2 += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y2.toFixed(1) + ' ';
    }
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <path d="${d1}" fill="none" stroke="${T.info}" stroke-width="2.2"/>
      <path d="${d2}" fill="none" stroke="${T.accent}" stroke-width="2.4"/>
      <text x="${w - pad.r}" y="${pad.t + 10}" fill="${T.info}" font-size="11" text-anchor="end">${esc(params.a || 'A')}</text>
      <text x="${w - pad.r}" y="${pad.t + 26}" fill="${T.accent}" font-size="11" text-anchor="end">${esc(params.b || 'B')}</text>
    `, T);
  }

  function renderIvCrush(params, T) {
    const w = 720, h = 300;
    const pad = { t: 48, r: 24, b: 40, l: 48 };
    let d = '';
    for (let i = 0; i <= 80; i++) {
      const x = i / 80;
      let iv = 0.25 + 0.2 * Math.min(x / 0.7, 1);
      if (x > 0.72) iv = 0.45 - (x - 0.72) * 1.2;
      if (x > 0.85) iv = 0.22 + 0.02 * Math.sin(i);
      const px = pad.l + x * (w - pad.l - pad.r);
      const py = h - pad.b - ((iv - 0.15) / 0.4) * (h - pad.t - pad.b);
      d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1) + ' ';
    }
    const earnX = pad.l + 0.72 * (w - pad.l - pad.r);
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <path d="${d}" fill="none" stroke="${T.accent}" stroke-width="2.6"/>
      <line x1="${earnX}" y1="${pad.t}" x2="${earnX}" y2="${h - pad.b}" stroke="${T.put}" stroke-dasharray="4,3"/>
      <text x="${earnX}" y="${pad.t + 14}" fill="${T.put}" font-size="11" text-anchor="middle">财报</text>
      <text x="${w / 2}" y="${h - 12}" fill="${T.muted}" font-size="10" text-anchor="middle">IV 爬升 → 财报后 Crush</text>
    `, T);
  }

  function renderCompareCards(params, T) {
    const w = 720, h = 280;
    const left = params.leftItems || [];
    const right = params.rightItems || [];
    const li = left.map((t, i) => `<text x="60" y="${120 + i * 28}" fill="${T.secondary}" font-size="13">• ${esc(t)}</text>`).join('');
    const ri = right.map((t, i) => `<text x="390" y="${120 + i * 28}" fill="${T.secondary}" font-size="13">• ${esc(t)}</text>`).join('');
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <rect x="40" y="52" width="300" height="200" rx="10" fill="${T.bgSoft}" stroke="${T.call}" stroke-width="1.5"/>
      <rect x="380" y="52" width="300" height="200" rx="10" fill="${T.bgSoft}" stroke="${T.put}" stroke-width="1.5"/>
      <text x="190" y="82" fill="${T.call}" font-size="14" font-weight="700" text-anchor="middle">${esc(params.left || 'A')}</text>
      <text x="530" y="82" fill="${T.put}" font-size="14" font-weight="700" text-anchor="middle">${esc(params.right || 'B')}</text>
      ${li}${ri}
    `, T);
  }

  function renderMatrix(params, T) {
    const w = 720, h = 340;
    const cells = [
      { x: 60, y: 70, t: params.tl },
      { x: 370, y: 70, t: params.tr },
      { x: 60, y: 190, t: params.bl },
      { x: 370, y: 190, t: params.br },
    ];
    const body = cells.map(c => `
      <rect x="${c.x}" y="${c.y}" width="290" height="100" rx="10" fill="${T.bgSoft}" stroke="${T.border}"/>
      ${multiLine(c.x + 145, c.y + 40, c.t || '', T, { size: 13 })}
    `).join('');
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderConceptBoxes(params, T) {
    const w = 720, h = 260;
    const boxes = params.boxes || [];
    const n = boxes.length;
    const gap = 12;
    const bw = Math.min(140, (w - 48 - gap * (n - 1)) / n);
    const total = n * bw + (n - 1) * gap;
    const x0 = (w - total) / 2;
    const body = boxes.map((b, i) => {
      const x = x0 + i * (bw + gap);
      return `
        <rect x="${x}" y="80" width="${bw}" height="120" rx="10" fill="${T.bgSoft}" stroke="${T.accent}" stroke-width="1.4"/>
        <text x="${x + bw / 2}" y="130" fill="${T.text}" font-size="12" font-weight="600" text-anchor="middle">
          ${esc(b).length > 8 ? esc(b).slice(0, 8) : esc(b)}
        </text>
        <text x="${x + bw / 2}" y="150" fill="${T.text}" font-size="12" font-weight="600" text-anchor="middle">
          ${esc(b).length > 8 ? esc(b).slice(8) : ''}
        </text>
        <circle cx="${x + bw / 2}" cy="100" r="12" fill="${T.accent}"/>
        <text x="${x + bw / 2}" y="104" fill="${T.bg}" font-size="12" font-weight="700" text-anchor="middle">${i + 1}</text>
      `;
    }).join('');
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderFlow(params, T) {
    const w = 720, h = 220;
    const steps = params.steps || [];
    const n = steps.length;
    const bw = Math.min(120, (w - 80) / n - 10);
    const body = steps.map((s, i) => {
      const x = 40 + i * ((w - 80) / n);
      const arrow = i < n - 1
        ? `<path d="M${x + bw + 4},110 L${x + (w - 80) / n - 8},110" stroke="${T.accent}" stroke-width="2" marker-end="url(#arr)"/>`
        : '';
      return `
        <rect x="${x}" y="80" width="${bw}" height="60" rx="8" fill="${T.bgSoft}" stroke="${T.border}"/>
        ${multiLine(x + bw / 2, 105, s, T, { size: 11, gap: 14 })}
        ${arrow}
      `;
    }).join('');
    return svgWrap(w, h, `
      <defs><marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="${T.accent}"/></marker></defs>
      ${titleText(w / 2, 32, params.title, T)}${body}
    `, T);
  }

  function renderPyramid(params, T) {
    const w = 720, h = 320;
    const levels = params.levels || [];
    const n = levels.length;
    const body = levels.map((lab, i) => {
      const idx = params.invert ? n - 1 - i : i;
      const width = 200 + idx * 90;
      const x = (w - width) / 2;
      const y = 55 + i * 55;
      const colors = [T.put, T.gold, T.accent, T.call, T.info];
      return `
        <rect x="${x}" y="${y}" width="${width}" height="44" rx="8" fill="${colors[i % colors.length]}" opacity="0.85"/>
        <text x="${w / 2}" y="${y + 28}" fill="${T.bg}" font-size="13" font-weight="700" text-anchor="middle">${esc(lab)}</text>
      `;
    }).join('');
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderTimeline(params, T) {
    const w = 720, h = 220;
    const items = params.items || [];
    const n = items.length;
    const y = 120;
    const x0 = 50, x1 = w - 50;
    const body = items.map((it, i) => {
      const x = x0 + (i / Math.max(n - 1, 1)) * (x1 - x0);
      return `
        <circle cx="${x}" cy="${y}" r="8" fill="${T.accent}"/>
        ${multiLine(x, y + 28, it, T, { size: 11, gap: 14 })}
      `;
    }).join('');
    return svgWrap(w, h, `
      ${titleText(w / 2, 32, params.title, T)}
      <line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="${T.border}" stroke-width="3"/>
      ${body}
    `, T);
  }

  function renderBar(params, T) {
    const w = 720, h = 300;
    const bars = params.bars || [];
    const max = Math.max(...bars.map(b => b.v), 1);
    const bw = Math.min(80, (w - 100) / bars.length - 16);
    const body = bars.map((b, i) => {
      const x = 60 + i * ((w - 100) / bars.length);
      const bh = (b.v / max) * 160;
      const y = 220 - bh;
      return `
        <rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="6" fill="${T.accent}" opacity="0.85"/>
        <text x="${x + bw / 2}" y="${y - 8}" fill="${T.text}" font-size="12" text-anchor="middle">${b.v}%</text>
        <text x="${x + bw / 2}" y="245" fill="${T.secondary}" font-size="11" text-anchor="middle">${esc(b.l)}</text>
      `;
    }).join('');
    return svgWrap(w, h, `${titleText(w / 2, 28, params.title, T)}${body}`, T);
  }

  function renderPie(params, T) {
    const w = 720, h = 300;
    const slices = params.slices || [];
    const cx = 260, cy = 160, r = 90;
    let angle = -Math.PI / 2;
    const colors = { info: T.info, call: T.call, accent: T.accent, put: T.put };
    const paths = slices.map((s) => {
      const a = (s.v / 100) * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      angle += a;
      const x2 = cx + r * Math.cos(angle);
      const y2 = cy + r * Math.sin(angle);
      const large = a > Math.PI ? 1 : 0;
      return `<path d="M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z" fill="${colors[s.c] || T.accent}" stroke="${T.bg}" stroke-width="2"/>`;
    }).join('');
    const legend = slices.map((s, i) =>
      `<text x="420" y="${100 + i * 28}" fill="${T.text}" font-size="13">${esc(s.l)}</text>`
    ).join('');
    return svgWrap(w, h, `${titleText(w / 2, 28, params.title, T)}${paths}${legend}`, T);
  }

  function renderTable(params, T) {
    const w = 720;
    const headers = params.headers || [];
    const rows = params.rows || [];
    const cols = headers.length;
    const cw = (w - 48) / cols;
    const rh = 36;
    const h = 70 + (rows.length + 1) * rh + 20;
    let body = '';
    headers.forEach((hd, i) => {
      body += `<rect x="${24 + i * cw}" y="58" width="${cw}" height="${rh}" fill="${T.accent}" opacity="0.2" stroke="${T.border}"/>
        <text x="${24 + i * cw + cw / 2}" y="${58 + 24}" fill="${T.text}" font-size="12" font-weight="700" text-anchor="middle">${esc(hd)}</text>`;
    });
    rows.forEach((row, ri) => {
      row.forEach((cell, ci) => {
        const y = 58 + (ri + 1) * rh;
        body += `<rect x="${24 + ci * cw}" y="${y}" width="${cw}" height="${rh}" fill="${ri % 2 ? T.bgSoft : T.bg}" stroke="${T.border}"/>
          <text x="${24 + ci * cw + cw / 2}" y="${y + 24}" fill="${T.secondary}" font-size="12" text-anchor="middle">${esc(cell)}</text>`;
      });
    });
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderCurveRisk(params, T) {
    const w = 720, h = 300;
    const pad = { t: 48, r: 24, b: 40, l: 48 };
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const x = i / 60;
      let yv;
      if (params.mode === 'decay') yv = 1 - Math.exp(-3 * x);
      else if (params.mode === 'roll-cost') yv = x * x * 0.9 + 0.05;
      else if (params.mode === 'gap') yv = x < 0.5 ? 0.15 + x * 0.2 : 0.25 + (x - 0.5) * 1.4;
      else yv = Math.pow(x, 1.8);
      const px = pad.l + x * (w - pad.l - pad.r);
      const py = h - pad.b - yv * (h - pad.t - pad.b);
      d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1) + ' ';
    }
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <path d="${d}" fill="none" stroke="${T.put}" stroke-width="2.6"/>
      <text x="${w / 2}" y="${h - 12}" fill="${T.muted}" font-size="10" text-anchor="middle">风险随变量上升（示意）</text>
    `, T);
  }

  function renderPremiumSplit(params, T) {
    const w = 720, h = 260;
    return svgWrap(w, h, `
      ${titleText(w / 2, 32, params.title, T)}
      <rect x="80" y="100" width="220" height="70" rx="10" fill="${T.call}" opacity="0.85"/>
      <text x="190" y="142" fill="${T.bg}" font-size="14" font-weight="700" text-anchor="middle">内在价值</text>
      <rect x="300" y="100" width="340" height="70" rx="10" fill="${T.accent}" opacity="0.85"/>
      <text x="470" y="142" fill="${T.bg}" font-size="14" font-weight="700" text-anchor="middle">时间价值（含 IV）</text>
      <text x="360" y="210" fill="${T.secondary}" font-size="13" text-anchor="middle">权利金 = 内在价值 + 时间价值</text>
    `, T);
  }

  function renderMoneyness(params, T) {
    const w = 720, h = 260;
    return svgWrap(w, h, `
      ${titleText(w / 2, 32, params.title, T)}
      <rect x="50" y="90" width="200" height="100" rx="10" fill="${T.call}" opacity="0.8"/>
      <rect x="260" y="90" width="200" height="100" rx="10" fill="${T.gold}" opacity="0.85"/>
      <rect x="470" y="90" width="200" height="100" rx="10" fill="${T.put}" opacity="0.75"/>
      <text x="150" y="140" fill="${T.bg}" font-size="16" font-weight="700" text-anchor="middle">ITM 实值</text>
      <text x="150" y="165" fill="${T.bg}" font-size="12" text-anchor="middle">有内在价值</text>
      <text x="360" y="140" fill="${T.bg}" font-size="16" font-weight="700" text-anchor="middle">ATM 平值</text>
      <text x="360" y="165" fill="${T.bg}" font-size="12" text-anchor="middle">最贵时间价值</text>
      <text x="570" y="140" fill="${T.bg}" font-size="16" font-weight="700" text-anchor="middle">OTM 虚值</text>
      <text x="570" y="165" fill="${T.bg}" font-size="12" text-anchor="middle">纯时间价值</text>
    `, T);
  }

  function renderOptionChain(params, T) {
    const w = 720, h = 300;
    const headers = ['Strike', 'Call Bid', 'Call Ask', 'IV', 'Put Bid', 'Put Ask'];
    const rows = [
      ['95', '6.20', '6.40', '28%', '1.10', '1.25'],
      ['100', '3.10', '3.25', '30%', '2.90', '3.05'],
      ['105', '1.20', '1.35', '32%', '5.80', '6.00'],
    ];
    let body = '';
    headers.forEach((h, i) => {
      body += `<text x="${50 + i * 110}" y="80" fill="${T.accent}" font-size="11" font-weight="700">${h}</text>`;
    });
    rows.forEach((r, ri) => {
      r.forEach((c, ci) => {
        body += `<text x="${50 + ci * 110}" y="${120 + ri * 36}" fill="${T.text}" font-size="13">${c}</text>`;
      });
    });
    body += `
      <rect x="40" y="100" width="640" height="40" fill="${T.gold}" opacity="0.15" stroke="${T.accent}" stroke-dasharray="4,2"/>
      <text x="360" y="250" fill="${T.secondary}" font-size="12" text-anchor="middle">黄框：ATM 附近 · 关注 IV、买卖价差、未平仓</text>
    `;
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderFactorTable(params, T) {
    return renderTable({
      title: params.title,
      headers: ['因素', 'Call', 'Put'],
      rows: [
        ['标的 ↑', '价格 ↑', '价格 ↓'],
        ['行权价 ↑', '更便宜', '更贵'],
        ['到期时间 ↑', '更贵', '更贵'],
        ['IV ↑', '更贵', '更贵'],
        ['利率 ↑', '略贵', '略便宜'],
        ['股息 ↑', '略便宜', '略贵'],
      ],
    }, T);
  }

  function renderIO(params, T) {
    const w = 720, h = 280;
    const inputs = params.inputs || [];
    const outputs = params.outputs || [];
    const left = inputs.map((t, i) =>
      `<rect x="40" y="${60 + i * 36}" width="160" height="28" rx="6" fill="${T.bgSoft}" stroke="${T.border}"/>
       <text x="120" y="${80 + i * 36}" fill="${T.text}" font-size="12" text-anchor="middle">${esc(t)}</text>`
    ).join('');
    const right = outputs.map((t, i) =>
      `<rect x="520" y="${60 + i * 36}" width="160" height="28" rx="6" fill="${T.bgSoft}" stroke="${T.accent}"/>
       <text x="600" y="${80 + i * 36}" fill="${T.text}" font-size="12" text-anchor="middle">${esc(t)}</text>`
    ).join('');
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      ${left}${right}
      <rect x="280" y="110" width="160" height="60" rx="12" fill="${T.accent}"/>
      <text x="360" y="145" fill="${T.bg}" font-size="14" font-weight="700" text-anchor="middle">BS 模型</text>
      <path d="M200,140 L280,140" stroke="${T.muted}" stroke-width="2"/>
      <path d="M440,140 L520,140" stroke="${T.muted}" stroke-width="2"/>
    `, T);
  }

  function renderStructure(params, T) {
    const w = 720, h = 280;
    const map = {
      'iron-condor': ['买更低 Put', '卖 Put', '卖 Call', '买更高 Call'],
      'collar': ['持有股票', '买保护 Put', '卖 Call 收租'],
      'diagonal': ['卖近月', '买远月', '不同行权价'],
    };
    const boxes = map[params.strategy] || ['腿 1', '腿 2', '腿 3'];
    return renderConceptBoxes({ title: params.title, boxes }, T);
  }

  function renderRoll(params, T) {
    const w = 720, h = 260;
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <rect x="60" y="90" width="200" height="80" rx="10" fill="${T.bgSoft}" stroke="${T.put}"/>
      <text x="160" y="125" fill="${T.text}" font-size="13" font-weight="700" text-anchor="middle">平仓当前合约</text>
      <text x="160" y="148" fill="${T.muted}" font-size="11" text-anchor="middle">Close</text>
      <path d="M270,130 L340,130" stroke="${T.accent}" stroke-width="2.5"/>
      <polygon points="340,130 328,124 328,136" fill="${T.accent}"/>
      <rect x="350" y="90" width="200" height="80" rx="10" fill="${T.bgSoft}" stroke="${T.call}"/>
      <text x="450" y="125" fill="${T.text}" font-size="13" font-weight="700" text-anchor="middle">开更远/更优合约</text>
      <text x="450" y="148" fill="${T.muted}" font-size="11" text-anchor="middle">Open (Roll)</text>
      <text x="600" y="135" fill="${T.secondary}" font-size="12">${esc(params.mode === 'down-out' ? '降行权价 + 延月' : params.mode === 'out' ? '同执行价延月' : '换月管理')}</text>
    `, T);
  }

  function renderDecisionTree(params, T) {
    const w = 720, h = 320;
    const nodes = params.nodes || [];
    const root = nodes[0] || '起点';
    const children = nodes.slice(1);
    let body = `
      <rect x="260" y="55" width="200" height="50" rx="10" fill="${T.accent}"/>
      <text x="360" y="85" fill="${T.bg}" font-size="12" font-weight="700" text-anchor="middle">${esc(root)}</text>
    `;
    children.forEach((c, i) => {
      const x = 40 + i * 170;
      body += `
        <line x1="360" y1="105" x2="${x + 70}" y2="170" stroke="${T.border}" stroke-width="1.5"/>
        <rect x="${x}" y="170" width="140" height="50" rx="8" fill="${T.bgSoft}" stroke="${T.border}"/>
        <text x="${x + 70}" y="200" fill="${T.text}" font-size="11" text-anchor="middle">${esc(c)}</text>
      `;
    });
    return svgWrap(w, h, `${titleText(w / 2, 28, params.title, T)}${body}`, T);
  }

  function renderRanked(params, T) {
    const w = 720, h = 300;
    const items = params.items || [];
    const body = items.map((it, i) => `
      <circle cx="70" cy="${70 + i * 40}" r="14" fill="${T.accent}"/>
      <text x="70" y="${75 + i * 40}" fill="${T.bg}" font-size="13" font-weight="700" text-anchor="middle">${i + 1}</text>
      <text x="100" y="${75 + i * 40}" fill="${T.text}" font-size="14">${esc(it)}</text>
    `).join('');
    return svgWrap(w, h, `${titleText(w / 2, 28, params.title, T)}${body}`, T);
  }

  function renderExpectancy(params, T) {
    const w = 720, h = 280;
    if (params.mode === 'rr') {
      return svgWrap(w, h, `
        ${titleText(w / 2, 28, params.title, T)}
        <rect x="100" y="100" width="120" height="80" rx="8" fill="${T.put}" opacity="0.85"/>
        <text x="160" y="145" fill="${T.bg}" font-size="14" font-weight="700" text-anchor="middle">亏 1R</text>
        <rect x="400" y="80" width="200" height="120" rx="8" fill="${T.call}" opacity="0.85"/>
        <text x="500" y="145" fill="${T.bg}" font-size="14" font-weight="700" text-anchor="middle">赚 2R+</text>
        <text x="360" y="230" fill="${T.secondary}" font-size="13" text-anchor="middle">盈亏比 ≥ 2 时，胜率 40% 也可正期望</text>
      `, T);
    }
    return svgWrap(w, h, `
      ${titleText(w / 2, 28, params.title, T)}
      <text x="360" y="100" fill="${T.text}" font-size="15" text-anchor="middle">期望值 E = 胜率 × 平均盈利 − 败率 × 平均亏损</text>
      <text x="360" y="150" fill="${T.secondary}" font-size="13" text-anchor="middle">高胜率低盈亏比 ≠ 一定赚 · 低胜率高盈亏比也可以</text>
      <text x="360" y="200" fill="${T.accent}" font-size="14" font-weight="700" text-anchor="middle">卖方常高胜率，但要防单笔大亏吞没</text>
    `, T);
  }

  function renderGreeksDashboard(params, T) {
    const w = 720, h = 280;
    const items = [
      { k: 'Δ Delta', v: '方向暴露', c: T.call },
      { k: 'Γ Gamma', v: 'Delta 加速度', c: T.gold },
      { k: 'Θ Theta', v: '时间损耗', c: T.put },
      { k: 'ν Vega', v: '波动率敏感', c: T.info },
    ];
    const body = items.map((it, i) => {
      const x = 40 + i * 170;
      return `
        <rect x="${x}" y="70" width="155" height="150" rx="12" fill="${T.bgSoft}" stroke="${it.c}" stroke-width="1.6"/>
        <text x="${x + 77}" y="120" fill="${it.c}" font-size="16" font-weight="700" text-anchor="middle">${it.k}</text>
        <text x="${x + 77}" y="160" fill="${T.secondary}" font-size="13" text-anchor="middle">${it.v}</text>
      `;
    }).join('');
    return svgWrap(w, h, `${titleText(w / 2, 32, params.title, T)}${body}`, T);
  }

  function renderHero(params, T) {
    const w = 720, h = 220;
    return svgWrap(w, h, `
      ${titleText(w / 2, 50, params.title, T, { size: 18 })}
      <text x="${w / 2}" y="100" fill="${T.secondary}" font-size="13" text-anchor="middle">${esc(params.caption || '')}</text>
      <rect x="200" y="130" width="320" height="8" rx="4" fill="${T.accent}" opacity="0.5"/>
      <text x="${w / 2}" y="175" fill="${T.muted}" font-size="12" text-anchor="middle">配合正文案例理解 · 链研社美股期权教程</text>
    `, T);
  }

  const RENDERERS = {
    'payoff': renderPayoff,
    'payoff-grid': renderPayoffGrid,
    'payoff-strategy': renderPayoffStrategy,
    'payoff-compare': renderPayoffCompare,
    'greeks-curve': renderGreeksCurve,
    'theta-decay': renderThetaDecay,
    'iv-smile': renderIvSmile,
    'thermometer': renderThermometer,
    'iv-rank': renderIvRank,
    'dual-line': renderDualLine,
    'iv-crush-chart': renderIvCrush,
    'compare-cards': renderCompareCards,
    'matrix-2x2': renderMatrix,
    'concept-boxes': renderConceptBoxes,
    'concept-flow': renderFlow,
    'pyramid': renderPyramid,
    'timeline': renderTimeline,
    'bar-chart': renderBar,
    'pie': renderPie,
    'table-visual': renderTable,
    'curve-risk': renderCurveRisk,
    'premium-split': renderPremiumSplit,
    'moneyness': renderMoneyness,
    'option-chain': renderOptionChain,
    'factor-table': renderFactorTable,
    'io-diagram': renderIO,
    'structure': renderStructure,
    'roll-diagram': renderRoll,
    'decision-tree': renderDecisionTree,
    'ranked-list': renderRanked,
    'expectancy': renderExpectancy,
    'greeks-dashboard': renderGreeksDashboard,
    'concept-hero': renderHero,
  };

  function renderOne(spec) {
    const T = theme();
    const name = spec.name || spec.id || '';
    const caption = spec.caption || spec.title || '';
    const classified = spec.kind
      ? { kind: spec.kind, params: spec.params || { title: caption || cleanTitle(name) } }
      : classify(name, caption);
    const kind = classified.kind;
    const params = Object.assign({ title: cleanTitle(name) }, classified.params || {});
    if (caption && !params.title) params.title = caption;
    const fn = RENDERERS[kind] || renderHero;
    try {
      return fn(params, T);
    } catch (e) {
      console.warn('[lesson-charts] render fail', name, e);
      return renderHero({ title: params.title || cleanTitle(name), caption: '示意图' }, T);
    }
  }

  function mount(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-lesson-chart]').forEach((el) => {
      const name = el.getAttribute('data-chart-name') || '';
      const caption = el.getAttribute('data-chart-caption') || '';
      const kind = el.getAttribute('data-chart-kind') || '';
      let params = {};
      try {
        params = JSON.parse(el.getAttribute('data-chart-params') || '{}');
      } catch (_) {}
      el.innerHTML = renderOne({ name, caption, kind: kind || undefined, params });
    });
  }

  // theme change re-render
  function observeTheme() {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => {
      mount(document);
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeTheme);
    } else {
      observeTheme();
    }
  }

  const api = {
    classify,
    renderOne,
    mount,
    cleanTitle,
  };
  global.LessonCharts = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
