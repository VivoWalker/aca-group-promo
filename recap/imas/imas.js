(function () {
  'use strict';

  const DATA_URL = '../data/imas-2026.json?v=20261226a';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const AVATAR_PALETTE = ['#2D2AC2', '#E01A22', '#00B55B', '#16161B', '#B48300', '#4E46E5', '#C0392B', '#007A3D'];
  const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const KIND_LABELS = {
    text: '纯文本',
    emoji: '动画表情',
    image: '图片',
    quote: '引用',
    appmsg: '应用消息',
    video: '视频',
    link: '链接',
    file: '文件',
    chatrecord: '聊天记录',
    miniprogram: '小程序',
    transfer: '转账',
    announce: '群公告',
    voice: '语音',
    location: '位置'
  };
  const UNKNOWN_KIND_LABELS = {
    file: '应用消息 / 文件',
    video: '视频'
  };

  const METRIC_META = {
    messages: { label: '发言', unit: '条' },
    stickers: { label: '动画表情', unit: '条' },
    images: { label: '图片', unit: '条' },
    quotes: { label: '发出引用', unit: '次' },
    night: { label: '凌晨 0–6 时', unit: '条' },
    repeat_total: { label: '复读参与', unit: '次' }
  };

  function getChartTheme() {
    const isDark = Boolean(window.ACA_THEME?.isDark?.()) || document.documentElement.dataset.theme === 'dark';
    return isDark
      ? {
          isDark: true,
          ink: '#F4F1EA',
          muted: '#989AB0',
          darkInk: '#111114',
          border: '#464C6B',
          grid: '#2C3045',
          track: '#242838',
          cardBg: '#171924',
          labelBgMain: '#1E2130',
          labelBgSub: '#171924',
          edgeMuted: '#5D6388',
          primary: '#7A88FF',
          primarySel: '#5867F5',
          secondary: '#1CD474',
          secondarySel: '#14A95B',
          peak: '#FF555C',
          yellow: '#FFD24A',
          heatColors: ['#1C1F2E', '#2A2F59', '#3E438F', '#5E64D9', '#8A94FF'],
          dayPartColors: ['#7A88FF', '#FFD24A', '#1CD474', '#FF555C'],
          donutColors: ['#7A88FF', '#FF555C', '#1CD474', '#FFD24A', '#989AB0'],
          emptyCellStroke: '#2E3349',
          filledCellStroke: 'rgba(255,255,255,0.22)'
        }
      : {
          isDark: false,
          ink: '#111114',
          muted: '#666672',
          darkInk: '#111114',
          border: '#111114',
          grid: '#DCD7CC',
          track: '#EFECE4',
          cardBg: '#FFFFFF',
          labelBgMain: '#FFFFFF',
          labelBgSub: '#FCFBF8',
          edgeMuted: '#9A9EB8',
          primary: '#2D2AC2',
          primarySel: '#1E1B8A',
          secondary: '#00B55B',
          secondarySel: '#009349',
          peak: '#E01A22',
          yellow: '#FFD036',
          heatColors: ['#FAF8F4', '#EEF0FF', '#B8B9F8', '#6361E8', '#2D2AC2'],
          dayPartColors: ['#2D2AC2', '#FFD036', '#00B55B', '#E01A22'],
          donutColors: ['#2D2AC2', '#E01A22', '#00B55B', '#FFD036', '#7A7E94'],
          emptyCellStroke: '#DDD8CC',
          filledCellStroke: 'rgba(17,17,20,0.45)'
        };
  }

  const state = {
    data: null,
    memberById: new Map(),
    memberByName: new Map(),
    pairs: [],
    partnersById: new Map(),
    dailyEnriched: [],
    weekdaySeries: [],
    hourlySeries: [],
    dayParts: [],
    splitStats: null,

    memberMetric: 'messages',
    timelineView: 'monthly',
    timelineIdx: -1,
    timelinePoints: [],

    selectedPairKey: null,
    pairSearch: '',
    mutualOnly: false,
    pairPage: 1,

    kwView: 'topics',
    topicSort: 'active_days',

    personalView: 'list',
    personalMemberId: null,
    personalSearch: '',
    personalSort: 'messages'
  };

  // ===== Helpers =====
  const fmt = (n) => Number(n || 0).toLocaleString('zh-CN');

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function shortLabel(str, maxLen = 10) {
    const s = String(str ?? '');
    return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
  }

  function initialChar(name) {
    const chars = Array.from(String(name || '?').trim());
    const clean = chars.find((ch) => !/^[\s「」【】\[\]()（）《》〈〉『』·._\-@#*]$/.test(ch));
    return (clean || chars[0] || '?').toUpperCase();
  }

  function avatarColor(id) {
    let h = 0;
    const s = String(id || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return AVATAR_PALETTE[h % AVATAR_PALETTE.length];
  }

  function svgEl(tag, attrs = {}, parent = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== null && v !== undefined) el.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(el);
    return el;
  }

  function displayNameHtml(member, maxLen = 0) {
    const raw = maxLen > 0 ? shortLabel(member.name, maxLen) : member.name;
    const star = member.source === 'export' ? '<span class="export-star" title="仅导出显示名（source=export）">*</span>' : '';
    return escapeHtml(raw) + star;
  }

  function displayNamePlain(member) {
    return member.source === 'export' ? `${member.name}*` : member.name;
  }

  function metricValue(m, key) {
    if (key === 'repeat_total') return (m.initiated || 0) + (m.followed || 0);
    return m[key] || 0;
  }

  function parseIsoDate(iso) {
    const [y, m, d] = String(iso).split(/[-.]/).map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function weekdayOf(iso) {
    const idx = (parseIsoDate(iso).getUTCDay() + 6) % 7;
    return WEEKDAY_LABELS[idx];
  }

  function pairKeyOf(p) {
    return `${p.a}|${p.b}`;
  }

  function buildInlineBarSvg(pct, fillColor, height = 10, rx = 1) {
    const ct = getChartTheme();
    const w = 100;
    const clamped = Math.max(0, Math.min(100, pct));
    const fillW = clamped > 0 ? Math.max(2, clamped) : 0;
    return `<svg class="rank-bar-svg" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="${w - 1}" height="${height - 1}" rx="${rx}" fill="${ct.track}" stroke="${ct.border}" stroke-width="1"/>
      ${fillW > 0 ? `<rect x="0.5" y="0.5" width="${Math.min(w - 1, fillW)}" height="${height - 1}" rx="${rx}" fill="${fillColor}" stroke="${ct.border}" stroke-width="1"/>` : ''}
    </svg>`;
  }

  function buildTwoPartShareSvg(pct1, pct2, label1, label2, color1, color2) {
    const ct = getChartTheme();
    const w = 600;
    const h = 28;
    const w1 = Math.max(0, Math.min(w, (pct1 / 100) * w));
    const w2 = Math.max(0, w - w1);
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label1)} ${pct1.toFixed(1)}%，${escapeHtml(label2)} ${pct2.toFixed(1)}%">
      <rect x="1" y="1" width="${Math.max(0, w1 - 1)}" height="${h - 2}" fill="${color1}" stroke="${ct.border}" stroke-width="1.5"/>
      <rect x="${w1}" y="1" width="${Math.max(0, w2 - 1)}" height="${h - 2}" fill="${color2}" stroke="${ct.border}" stroke-width="1.5"/>
      ${pct1 >= 16 ? `<text x="${w1 / 2}" y="18.5" text-anchor="middle" fill="${ct.isDark ? ct.darkInk : '#FFFFFF'}" font-size="11.5" font-weight="800">${escapeHtml(label1)} ${pct1.toFixed(1)}%</text>` : ''}
      ${pct2 >= 16 ? `<text x="${w1 + w2 / 2}" y="18.5" text-anchor="middle" fill="${ct.darkInk}" font-size="11.5" font-weight="800">${escapeHtml(label2)} ${pct2.toFixed(1)}%</text>` : ''}
    </svg>`;
  }

  // ===== Derive Normalized Views Directly From Verified Data =====
  function prepareData(raw) {
    state.data = raw;
    state.memberById.clear();
    state.memberByName.clear();
    state.partnersById.clear();

    raw.members.forEach((m) => {
      state.memberById.set(m.id, m);
      state.memberByName.set(m.name, m);
      state.partnersById.set(m.id, []);
    });

    // Normalize quote_pairs onto member ids
    state.pairs = (raw.quote_pairs || []).map((p) => {
      const mA = state.memberByName.get(p.left);
      const mB = state.memberByName.get(p.right);
      const a = mA ? mA.id : p.left;
      const b = mB ? mB.id : p.right;
      const aToB = p.left_quotes_right || 0;
      const bToA = p.right_quotes_left || 0;
      const mutual = aToB > 0 && bToA > 0;
      const item = { a, b, a_to_b: aToB, b_to_a: bToA, total: p.total || (aToB + bToA), mutual };
      if (state.partnersById.has(a)) {
        state.partnersById.get(a).push({ id: b, count: item.total, sent: aToB, received: bToA, mutual });
      }
      if (state.partnersById.has(b)) {
        state.partnersById.get(b).push({ id: a, count: item.total, sent: bToA, received: aToB, mutual });
      }
      return item;
    });

    state.partnersById.forEach((list) => {
      list.sort((x, y) => y.count - x.count);
    });

    // Daily enriched + heat level (0 for 0 messages, 1..4 by quartiles among non-zero days)
    const nonZero = raw.days.map((d) => d.messages).filter((c) => c > 0).sort((a, b) => a - b);
    const q = (p) => nonZero[Math.min(nonZero.length - 1, Math.floor(nonZero.length * p))] || 1;
    const t1 = q(0.25);
    const t2 = q(0.5);
    const t3 = q(0.75);

    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    state.dailyEnriched = raw.days.map((d) => {
      const wIdx = (parseIsoDate(d.date).getUTCDay() + 6) % 7;
      weekdayTotals[wIdx] += d.messages;
      let level = 0;
      if (d.messages > 0) {
        if (d.messages <= t1) level = 1;
        else if (d.messages <= t2) level = 2;
        else if (d.messages <= t3) level = 3;
        else level = 4;
      }
      return {
        iso: d.date,
        date: d.date.replace(/-/g, '.'),
        weekday: WEEKDAY_LABELS[wIdx],
        count: d.messages,
        members: d.accounts,
        level
      };
    });

    state.weekdaySeries = WEEKDAY_LABELS.map((label, i) => ({
      label,
      count: weekdayTotals[i]
    }));

    state.hourlySeries = raw.hourly.map((count, hour) => ({ hour, count }));

    const totalMsg = raw.summary.messages || 1;
    const sumHours = (from, to) => raw.hourly.slice(from, to + 1).reduce((s, v) => s + v, 0);
    const dpDefs = [
      { label: '凌晨', range: '00:00–05:59', count: sumHours(0, 5) },
      { label: '上午', range: '06:00–11:59', count: sumHours(6, 11) },
      { label: '下午', range: '12:00–17:59', count: sumHours(12, 17) },
      { label: '夜晚', range: '18:00–23:59', count: sumHours(18, 23) }
    ];
    state.dayParts = dpDefs.map((p) => ({ ...p, pct: (p.count / totalMsg) * 100 }));

    // Aug 1 split (148 days vs 148 days)
    const h1Days = raw.days.filter((d) => d.date < raw.meta.split_date);
    const h2Days = raw.days.filter((d) => d.date >= raw.meta.split_date);
    const h1Msg = h1Days.reduce((s, d) => s + d.messages, 0);
    const h2Msg = h2Days.reduce((s, d) => s + d.messages, 0);
    const h1Months = raw.months.slice(0, 5);
    const h2Months = raw.months.slice(5);
    const h1Vivo = h1Months.reduce((s, m) => s + m.vivo, 0);
    const h1Other = h1Months.reduce((s, m) => s + m.other, 0);
    const h2Vivo = h2Months.reduce((s, m) => s + m.vivo, 0);
    const h2Other = h2Months.reduce((s, m) => s + m.other, 0);
    const deltaTotal = h2Msg - h1Msg;
    const deltaVivo = h2Vivo - h1Vivo;
    const deltaOther = h2Other - h1Other;

    state.splitStats = {
      h1Days: h1Days.length,
      h2Days: h2Days.length,
      h1Msg,
      h2Msg,
      h1Avg: h1Days.length ? h1Msg / h1Days.length : 0,
      h2Avg: h2Days.length ? h2Msg / h2Days.length : 0,
      h1Pct: (h1Msg / totalMsg) * 100,
      h2Pct: (h2Msg / totalMsg) * 100,
      h1Vivo,
      h1Other,
      h2Vivo,
      h2Other,
      deltaTotal,
      deltaVivo,
      deltaOther,
      deltaVivoPct: deltaTotal ? (deltaVivo / deltaTotal) * 100 : 0,
      deltaOtherPct: deltaTotal ? (deltaOther / deltaTotal) * 100 : 0
    };
  }

  // ===== Hero & 01 // Overview =====
  function renderHeroAndOverview() {
    const { meta, summary, members, peak_days: peakDays } = state.data;
    const sp = state.splitStats;
    const ct = getChartTheme();
    const totalMsg = summary.messages;
    const dailyAvg = totalMsg / meta.total_days;
    const top3Sum = members.slice(0, 3).reduce((s, m) => s + m.messages, 0);
    const top3Pct = (top3Sum / totalMsg) * 100;
    const exportCount = members.filter((m) => m.source === 'export').length;

    document.getElementById('heroSubtitle').textContent =
      `${meta.start_date} — ${meta.end_date} · ${fmt(totalMsg)} 条消息，群名最后改成了 Gong Cha?`;
    document.getElementById('heroDateRange').textContent = `${meta.start_date.slice(5)} — ${meta.end_date.slice(5)}`;
    document.getElementById('heroAccountsChip').textContent = fmt(summary.accounts);
    document.getElementById('heroStreakChip').textContent = fmt(summary.longest_streak);
    document.getElementById('heroBigMessages').textContent = fmt(totalMsg);
    document.getElementById('heroSnapshotCaption').textContent =
      `有效消息总数（${fmt(meta.total_days)} 个自然日 · 含 ${summary.unknown.length} 条无署名）`;

    document.getElementById('heroMiniSplit').innerHTML = `
      <div class="mini-split-item">
        <span class="mini-split-label">前 ${sp.h1Days} 天（03.06–07.31）</span>
        <span class="mini-split-val">${fmt(sp.h1Msg)}</span>
        <span class="mini-split-pct">${sp.h1Pct.toFixed(1)}% · 日均 ${sp.h1Avg.toFixed(1)} 条</span>
      </div>
      <div class="mini-split-item is-g2">
        <span class="mini-split-label">后 ${sp.h2Days} 天（08.01–12.26）</span>
        <span class="mini-split-val">${fmt(sp.h2Msg)}</span>
        <span class="mini-split-pct">${sp.h2Pct.toFixed(1)}% · 日均 ${sp.h2Avg.toFixed(1)} 条</span>
      </div>
    `;

    const kpis = [
      {
        cls: '',
        label: '有效消息总数',
        val: fmt(totalMsg),
        sub: `日均 ${dailyAvg.toFixed(1)} 条 · 原始 ${fmt(summary.raw)} 扣 ${fmt(summary.system)} 系统`
      },
      {
        cls: 'is-red',
        label: '可识别发言账号',
        val: fmt(summary.accounts),
        sub: `前三占 ${top3Pct.toFixed(1)}% · ${exportCount} 位为导出名*`
      },
      {
        cls: 'is-green',
        label: '活跃天数 / 连续',
        val: `${fmt(summary.active_days)} 天`,
        sub: `04.19 起连续 ${fmt(summary.longest_streak)} 天 · 仅 3 天静默`
      },
      {
        cls: 'is-yellow',
        label: '有效非空白字数',
        val: fmt(summary.characters),
        sub: `相当于约 ${fmt(Math.round(summary.characters / 2000))} 篇 2,000 字 Essay`
      }
    ];
    document.getElementById('overviewKpis').innerHTML = kpis.map((k) => `
      <div class="kpi-card ${k.cls}">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-value">${escapeHtml(k.val)}</div>
        <div class="kpi-sub">${escapeHtml(k.sub)}</div>
      </div>
    `).join('');

    document.getElementById('splitCompareContent').innerHTML = `
      <div class="share-block">
        <div class="share-header">
          <span class="share-title">把 ${meta.total_days} 天对半切：8 月 1 日前后消息量对比</span>
          <span class="share-sub">后半程日均约为前半程 ${(sp.h2Avg / sp.h1Avg).toFixed(2)}×</span>
        </div>
        <div class="share-svg-wrap">${buildTwoPartShareSvg(sp.h1Pct, sp.h2Pct, '前半 148 天', '后半 148 天', ct.primary, ct.secondary)}</div>
        <div class="share-legend">
          <span class="share-legend-item"><span class="dot dot-g1"></span>03.06–07.31：${fmt(sp.h1Msg)} 条（日均 ${sp.h1Avg.toFixed(1)}）</span>
          <span class="share-legend-item"><span class="dot dot-g2"></span>08.01–12.26：${fmt(sp.h2Msg)} 条（日均 ${sp.h2Avg.toFixed(1)}）</span>
        </div>
      </div>
      <div class="share-block">
        <div class="share-header">
          <span class="share-title">后半程净增 ${fmt(sp.deltaTotal)} 条的消息来源拆分</span>
          <span class="share-sub">其余消息含无署名记录</span>
        </div>
        <div class="share-svg-wrap">${buildTwoPartShareSvg(sp.deltaVivoPct, sp.deltaOtherPct, 'Vivo Walker', '其余消息', ct.peak, ct.secondary)}</div>
        <div class="share-legend">
          <span class="share-legend-item"><span class="dot dot-peak"></span>Vivo Walker：${fmt(sp.h1Vivo)} → ${fmt(sp.h2Vivo)}（+${fmt(sp.deltaVivo)}）</span>
          <span class="share-legend-item"><span class="dot dot-g2"></span>其余消息：${fmt(sp.h1Other)} → ${fmt(sp.h2Other)}（占增量 ${sp.deltaOtherPct.toFixed(1)}%）</span>
        </div>
        <div class="split-note-box">
          月发言满百人数从 <strong>7 月的 4 人</strong>增至 <strong>9 月的 10 人</strong>（9 月 7,339 条居首）。首尾月份不完整，月份差异不能直接归因于开学或拉新。
        </div>
      </div>
    `;

    const topPeak = peakDays[0];
    const peakIso = `2026-${topPeak.date}`;
    const ratioToAvg = topPeak.messages / dailyAvg;
    document.getElementById('peakDayContent').innerHTML = `
      <div class="peak-date-row">
        <span class="peak-date">2026.${escapeHtml(topPeak.date.replace('-', '.'))}</span>
        <span class="peak-weekday">${escapeHtml(weekdayOf(peakIso))}</span>
      </div>
      <div class="peak-metrics">
        <div class="peak-stat"><strong>${fmt(topPeak.accounts)}</strong><span>位发言账号</span></div>
        <div class="peak-stat"><strong>${fmt(topPeak.messages)}</strong><span>条消息</span></div>
        <div class="peak-stat"><strong>${ratioToAvg.toFixed(1)}×</strong><span>相对日均</span></div>
      </div>
      <p class="peak-breakdown"><strong>当天聊过：</strong>${escapeHtml(topPeak.discussion_note)}。</p>
    `;

    document.getElementById('peakDaysContent').innerHTML = `
      <div class="peak-days-grid">
        ${peakDays.map((pd, i) => `
          <div class="peak-day-tile ${i === 0 ? 'is-top1' : ''}">
            <div class="peak-day-tile-head">
              <span class="peak-day-rank">#${i + 1}</span>
              <span class="peak-day-date">${escapeHtml(pd.date.replace('-', '.'))}</span>
            </div>
            <div class="peak-day-nums">
              <strong>${fmt(pd.messages)}</strong>
              <span>${fmt(pd.accounts)} 位账号</span>
            </div>
            <div class="peak-day-topic">${escapeHtml(pd.discussion_note)}</div>
          </div>
        `).join('')}
      </div>
      <div class="tie-banner">
        <span>单日发言人数最高纪录：<strong>${fmt(meta.max_daily_accounts)} 位账号</strong>（共 ${meta.max_daily_accounts_dates.length} 天并列）</span>
        <span class="tie-dates">
          ${meta.max_daily_accounts_dates.map((d) => `<span class="tie-date-chip">${escapeHtml(d.replace('-', '.'))}</span>`).join('')}
        </span>
      </div>
    `;

    // 06 // Memories
    document.getElementById('memoriesDesc').textContent =
      `${meta.start_date} — ${meta.end_date} · 连续活跃 ${fmt(summary.longest_streak)} 天 · 最热一天 2026.${topPeak.date.replace('-', '.')}（${fmt(topPeak.messages)} 条）`;
    document.getElementById('memoriesStats').innerHTML = [
      [fmt(totalMsg), '条有效消息'],
      [fmt(summary.accounts), '个可识别账号'],
      [fmt(summary.active_days), '个活跃日'],
      [fmt(summary.characters), '非空白字'],
      [fmt(state.data.renames.length), '次群名记录']
    ].map(([v, l]) => `<span class="mem-pill"><strong>${escapeHtml(v)}</strong>${escapeHtml(l)}</span>`).join('');
  }

  // ===== 02 // Members Leaderboard =====
  function renderMembersSection() {
    const { members, summary } = state.data;
    const metric = state.memberMetric;
    const ct = getChartTheme();
    const meta = METRIC_META[metric];

    document.querySelectorAll('#memberMetricTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.metric === metric;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    const sorted = [...members]
      .sort((a, b) => metricValue(b, metric) - metricValue(a, metric) || a.rank - b.rank)
      .slice(0, 10);
    const maxVal = metricValue(sorted[0], metric) || 1;
    const listEl = document.getElementById('memberRankList');

    listEl.innerHTML = sorted.map((m, idx) => {
      const rank = idx + 1;
      const val = metricValue(m, metric);
      const pct = maxVal ? (val / maxVal) * 100 : 0;
      let subText = '';
      if (metric === 'messages') {
        subText = `占全群 ${((m.messages / summary.messages) * 100).toFixed(1)}% · ${m.active_days} 天`;
      } else if (metric === 'stickers') {
        subText = `占个人 ${m.messages ? ((m.stickers / m.messages) * 100).toFixed(1) : '0.0'}%`;
      } else if (metric === 'images') {
        subText = `占全群图片 ${((m.images / summary.kinds.image) * 100).toFixed(1)}%`;
      } else if (metric === 'quotes') {
        subText = `活跃 ${fmt(m.active_days)} 天`;
      } else if (metric === 'night') {
        subText = `占个人 ${m.messages ? ((m.night / m.messages) * 100).toFixed(1) : '0.0'}%`;
      } else {
        subText = `发起 ${fmt(m.initiated)} · 跟读 ${fmt(m.followed)}`;
      }
      return `
        <button type="button" class="rank-row ${rank <= 3 ? `is-top${rank}` : ''}" data-open-member="${escapeHtml(m.id)}">
          <span class="rank-num">#${rank}</span>
          <span class="avatar-chip" style="background:${avatarColor(m.id)}">${escapeHtml(initialChar(m.name))}</span>
          <span class="rank-main">
            <span class="rank-name" title="${escapeHtml(displayNamePlain(m))}">${displayNameHtml(m)}</span>
            ${buildInlineBarSvg(pct, rank === 1 ? ct.peak : ct.primary, 10, 1)}
          </span>
          <span class="rank-score">
            <strong>${fmt(val)}</strong>
            <span>${escapeHtml(meta.unit)} · ${escapeHtml(subText)}</span>
          </span>
        </button>
      `;
    }).join('');
  }

  // ===== 03 // Timeline & Renames =====
  const mobileCharts = matchMedia('(max-width: 720px)');

  function renderTimelineSection() {
    const view = state.timelineView;
    const ct = getChartTheme();
    const { months, meta, summary } = state.data;

    document.querySelectorAll('#timelineViewTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.tlView === view;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    document.getElementById('timelineJumpPeakBtn').hidden = !(view === 'daily' || view === 'heatmap');

    if (view === 'monthly') state.timelinePoints = months;
    else if (view === 'daily' || view === 'heatmap') state.timelinePoints = state.dailyEnriched;
    else if (view === 'weekday') state.timelinePoints = state.weekdaySeries;
    else state.timelinePoints = state.hourlySeries;

    if (state.timelineIdx < 0 || state.timelineIdx >= state.timelinePoints.length) {
      let bestIdx = 0;
      let bestVal = -1;
      state.timelinePoints.forEach((p, i) => {
        const v = p.messages ?? p.count ?? 0;
        if (v > bestVal) { bestVal = v; bestIdx = i; }
      });
      state.timelineIdx = bestIdx;
    }

    const stage = document.getElementById('timelineSvgStage');
    stage.classList.toggle('mobile-calendar', mobileCharts.matches && view === 'heatmap');
    stage.innerHTML = '';
    const legendEl = document.getElementById('timelineLegend');

    if (view === 'monthly') {
      renderMonthlyStackedSvg(stage, months);
      legendEl.innerHTML = `
        <span class="legend-item"><span class="dot dot-g1"></span>Vivo Walker</span>
        <span class="legend-item"><span class="dot dot-g2"></span>其余消息（含无署名）</span>
        <span class="legend-item"><span class="dot dot-peak"></span>选中 / 08.01 分界</span>`;
    } else if (view === 'daily') {
      renderDailyAreaSvg(stage, state.dailyEnriched);
      legendEl.innerHTML = `
        <span class="legend-item"><span class="heat-swatch" style="background:${ct.primary}"></span>每日消息数</span>
        <span class="legend-item"><span class="dot dot-peak"></span>08.01 对半分界</span>`;
    } else if (view === 'weekday') {
      renderSimpleBarSvg(stage, state.weekdaySeries, (d) => d.label, ct.primary);
      legendEl.innerHTML = `<span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>选中 / 最高星期</span>`;
    } else if (view === 'hourly') {
      renderSimpleBarSvg(stage, state.hourlySeries, (d) => `${d.hour}h`, ct.secondary, true);
      legendEl.innerHTML = `<span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>选中 / 最忙小时（22h）</span>`;
    } else {
      if (mobileCharts.matches) renderMobileCalendar(stage, state.dailyEnriched);
      else renderHeatmapSvg(stage, state.dailyEnriched);
      legendEl.innerHTML = `<span class="legend-item">少</span>
        ${ct.heatColors.map((c) => `<span class="heat-swatch" style="background:${c}"></span>`).join('')}
        <span class="legend-item">多</span>
        <span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>最高日（11.28）</span>`;
    }

    updateTimelineReadout();
    renderDayParts(meta, summary);
  }

  function updateTimelineReadout() {
    const view = state.timelineView;
    const p = state.timelinePoints[state.timelineIdx];
    const el = document.getElementById('timelineReadout');
    if (!p) {
      el.textContent = '暂无数据';
      return;
    }
    const totalMsg = state.data.summary.messages || 1;
    if (view === 'monthly') {
      el.innerHTML = `<span class="readout-label">2026 年 ${escapeHtml(p.month)}</span>
        <span class="readout-val">${fmt(p.messages)} 条</span>
        <span class="readout-detail">Vivo Walker ${fmt(p.vivo)} · 其余 ${fmt(p.other)} · ${fmt(p.accounts)} 人发言（满百 ${fmt(p.at_least_100)} 人）· 日均 ${p.daily_avg.toFixed(1)}</span>`;
    } else if (view === 'daily' || view === 'heatmap') {
      const note = p.count === 0 ? '静默日（当日无有效消息）' : `${fmt(p.members)} 位可识别账号发言`;
      el.innerHTML = `<span class="readout-label">${escapeHtml(p.date)}（${escapeHtml(p.weekday)}）</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">${escapeHtml(note)}</span>`;
    } else if (view === 'weekday') {
      el.innerHTML = `<span class="readout-label">${escapeHtml(p.label)}</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">占覆盖期总消息 ${((p.count / totalMsg) * 100).toFixed(1)}%</span>`;
    } else {
      const hh = String(p.hour).padStart(2, '0');
      const nh = String((p.hour + 1) % 24).padStart(2, '0');
      el.innerHTML = `<span class="readout-label">${hh}:00 – ${nh}:00</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">占全群总消息 ${((p.count / totalMsg) * 100).toFixed(2)}%</span>`;
    }
  }

  function renderMonthlyStackedSvg(stage, months) {
    const ct = getChartTheme();
    const W = 720;
    const H = 274;
    const pad = { l: 48, r: 18, t: 30, b: 36 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const maxV = Math.max(1, ...months.map((d) => d.messages));
    const slotW = cw / months.length;
    const barW = Math.min(46, slotW * 0.64);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '每月消息量堆叠柱状图' }, stage);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ch - (i / 4) * ch;
      svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: ct.grid, 'stroke-width': 1, 'stroke-dasharray': i === 0 ? '' : '3 3' }, svg);
      const t = svgEl('text', { x: pad.l - 6, y: y + 4, 'text-anchor': 'end', fill: ct.muted, 'font-size': 10.5, 'font-weight': 700 }, svg);
      t.textContent = fmt(Math.round((maxV * i) / 4));
    }

    months.forEach((d, idx) => {
      const cx = pad.l + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const isSel = idx === state.timelineIdx;
      const g = svgEl('g', { class: 'svg-bar' }, svg);
      g.addEventListener('click', () => { state.timelineIdx = idx; renderTimelineSection(); });

      const hVivo = (d.vivo / maxV) * ch;
      const hOther = (d.other / maxV) * ch;
      if (d.vivo > 0) {
        svgEl('rect', {
          x, y: pad.t + ch - hVivo, width: barW, height: hVivo,
          fill: isSel ? ct.primarySel : ct.primary,
          stroke: isSel ? ct.peak : ct.border, 'stroke-width': isSel ? 2.5 : 1.5
        }, g);
      }
      if (d.other > 0) {
        svgEl('rect', {
          x, y: pad.t + ch - hVivo - hOther, width: barW, height: hOther,
          fill: isSel ? ct.secondarySel : ct.secondary,
          stroke: isSel ? ct.peak : ct.border, 'stroke-width': isSel ? 2.5 : 1.5
        }, g);
      }

      if (isSel) {
        const totH = (d.messages / maxV) * ch;
        const valT = svgEl('text', { x: cx, y: pad.t + ch - totH - 6, 'text-anchor': 'middle', fill: ct.peak, 'font-size': 11, 'font-weight': 900 }, g);
        valT.textContent = fmt(d.messages);
      }

      svgEl('rect', { x: pad.l + idx * slotW, y: pad.t, width: slotW, height: ch, fill: 'transparent' }, g);

      const lbl = svgEl('text', { x: cx, y: H - 14, 'text-anchor': 'middle', fill: isSel ? ct.peak : ct.ink, 'font-size': 11, 'font-weight': isSel ? 900 : 700 }, svg);
      lbl.textContent = d.month;
    });

    // 08.01 split marker between 07月 (idx 4) and 08月 (idx 5)
    const splitX = pad.l + 5 * slotW;
    svgEl('line', { x1: splitX, y1: pad.t - 8, x2: splitX, y2: pad.t + ch, stroke: ct.peak, 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, svg);
    svgEl('rect', { x: splitX - 50, y: 4, width: 100, height: 18, rx: 2, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.2 }, svg);
    const mt = svgEl('text', { x: splitX, y: 16.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': 10, 'font-weight': 900 }, svg);
    mt.textContent = '08.01 对半分界';
  }

  function renderDailyAreaSvg(stage, items) {
    const ct = getChartTheme();
    const W = 720;
    const H = 274;
    const pad = { l: 48, r: 18, t: 30, b: 36 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const maxV = Math.max(1, ...items.map((d) => d.count));
    const xOf = (i) => pad.l + (items.length <= 1 ? cw / 2 : (i / (items.length - 1)) * cw);
    const yOf = (v) => pad.t + ch - (v / maxV) * ch;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '296 天每日消息面积图' }, stage);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ch - (i / 4) * ch;
      svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: ct.grid, 'stroke-width': 1, 'stroke-dasharray': i === 0 ? '' : '3 3' }, svg);
      const t = svgEl('text', { x: pad.l - 6, y: y + 4, 'text-anchor': 'end', fill: ct.muted, 'font-size': 10.5, 'font-weight': 700 }, svg);
      t.textContent = fmt(Math.round((maxV * i) / 4));
    }

    const linePts = items.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.count).toFixed(1)}`).join(' ');
    const areaPts = `${xOf(0).toFixed(1)},${(pad.t + ch).toFixed(1)} ${linePts} ${xOf(items.length - 1).toFixed(1)},${(pad.t + ch).toFixed(1)}`;
    svgEl('polygon', { points: areaPts, fill: ct.primary, 'fill-opacity': 0.22 }, svg);
    svgEl('polyline', { points: linePts, fill: 'none', stroke: ct.primary, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, svg);

    let lastYm = '';
    items.forEach((d, i) => {
      const ym = d.date.slice(0, 7);
      if (ym !== lastYm && (i === 0 || d.date.endsWith('.01'))) {
        lastYm = ym;
        const t = svgEl('text', { x: xOf(i), y: H - 14, 'text-anchor': i === 0 ? 'start' : 'middle', fill: ct.ink, 'font-size': 10.5, 'font-weight': 700 }, svg);
        t.textContent = Number(ym.slice(5)) + '月';
      }
    });

    const splitIdx = items.findIndex((d) => d.iso === state.data.meta.split_date);
    if (splitIdx >= 0) {
      const mx = xOf(splitIdx);
      svgEl('line', { x1: mx, y1: pad.t - 8, x2: mx, y2: pad.t + ch, stroke: ct.peak, 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, svg);
      svgEl('rect', { x: Math.min(W - 106, Math.max(pad.l, mx - 50)), y: 4, width: 100, height: 18, rx: 2, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.2 }, svg);
      const mt = svgEl('text', { x: Math.min(W - 56, Math.max(pad.l + 50, mx)), y: 16.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': 10, 'font-weight': 900 }, svg);
      mt.textContent = '08.01 对半分界';
    }

    const sel = items[state.timelineIdx];
    if (sel) {
      const sx = xOf(state.timelineIdx);
      const sy = yOf(sel.count);
      svgEl('line', { x1: sx, y1: pad.t, x2: sx, y2: pad.t + ch, stroke: ct.ink, 'stroke-width': 1, 'stroke-dasharray': '2 2', opacity: 0.6 }, svg);
      svgEl('circle', { cx: sx, cy: sy, r: 5.5, fill: ct.peak, stroke: ct.border, 'stroke-width': 1.8, class: 'svg-dot' }, svg);
    }

    const hitRect = svgEl('rect', { x: pad.l, y: pad.t, width: cw, height: ch, fill: 'transparent', style: 'cursor:crosshair' }, svg);
    hitRect.addEventListener('click', (e) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const ratio = Math.max(0, Math.min(1, (relX - pad.l) / cw));
      state.timelineIdx = Math.round(ratio * (items.length - 1));
      renderTimelineSection();
    });
  }

  function renderSimpleBarSvg(stage, items, labelFn, baseColor, compactLabels = false) {
    const ct = getChartTheme();
    const W = 720;
    const H = 264;
    const pad = { l: 48, r: 16, t: 28, b: 36 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const maxV = Math.max(1, ...items.map((d) => d.count));
    const slotW = cw / items.length;
    const barW = Math.max(10, Math.min(48, slotW * 0.66));
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '时段柱状图' }, stage);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ch - (i / 4) * ch;
      svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: ct.grid, 'stroke-width': 1, 'stroke-dasharray': i === 0 ? '' : '3 3' }, svg);
      const t = svgEl('text', { x: pad.l - 6, y: y + 4, 'text-anchor': 'end', fill: ct.muted, 'font-size': 10.5, 'font-weight': 700 }, svg);
      t.textContent = fmt(Math.round((maxV * i) / 4));
    }

    items.forEach((d, idx) => {
      const cx = pad.l + idx * slotW + slotW / 2;
      const h = (d.count / maxV) * ch;
      const isSel = idx === state.timelineIdx;
      const g = svgEl('g', { class: 'svg-bar' }, svg);
      g.addEventListener('click', () => { state.timelineIdx = idx; renderTimelineSection(); });
      svgEl('rect', {
        x: cx - barW / 2, y: pad.t + ch - h, width: barW, height: Math.max(1, h),
        fill: isSel ? ct.peak : baseColor,
        stroke: ct.border, 'stroke-width': 1.5
      }, g);
      svgEl('rect', { x: pad.l + idx * slotW, y: pad.t, width: slotW, height: ch, fill: 'transparent' }, g);

      if (isSel) {
        const vt = svgEl('text', { x: cx, y: pad.t + ch - h - 6, 'text-anchor': 'middle', fill: ct.peak, 'font-size': 11, 'font-weight': 900 }, g);
        vt.textContent = fmt(d.count);
      }

      if (!compactLabels || idx % 2 === 0 || isSel) {
        const lbl = svgEl('text', { x: cx, y: H - 14, 'text-anchor': 'middle', fill: isSel ? ct.peak : ct.ink, 'font-size': compactLabels ? 10 : 11.5, 'font-weight': isSel ? 900 : 700 }, svg);
        lbl.textContent = labelFn(d);
      }
    });
  }

  function renderMobileCalendar(stage, items) {
    const ct = getChartTheme();
    const peak = Math.max(1, ...items.map((d) => d.count));
    const header = document.createElement('div');
    header.className = 'calendar-week';
    for (const label of ['月份', '周一', '周二', '周三', '周四', '周五', '周六', '周日']) {
      const span = document.createElement('span');
      span.textContent = label;
      header.append(span);
    }
    stage.append(header);

    let month;
    let grid;
    let selected;
    items.forEach((day, idx) => {
      const ym = day.date.slice(0, 7);
      if (ym !== month) {
        month = ym;
        grid = document.createElement('div');
        grid.className = 'calendar-month';
        const label = document.createElement('strong');
        label.textContent = Number(ym.slice(5)) + '月';
        grid.append(label);
        stage.append(grid);
      }
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'calendar-day';
      cell.textContent = Number(day.date.slice(-2));
      cell.style.gridColumn = 2 + (parseIsoDate(day.iso).getUTCDay() + 6) % 7;
      cell.style.backgroundColor = day.count === peak ? ct.peak : ct.heatColors[day.level];
      cell.style.color = day.count === peak || day.level >= 3 ? (ct.isDark ? ct.darkInk : '#fff') : ct.ink;
      cell.setAttribute('aria-label', `${day.date} ${day.weekday}，${fmt(day.count)} 条消息`);
      cell.tabIndex = idx === state.timelineIdx ? 0 : -1;
      cell.setAttribute('aria-pressed', String(idx === state.timelineIdx));
      if (idx === state.timelineIdx) selected = cell;
      cell.addEventListener('click', () => {
        if (selected) {
          selected.tabIndex = -1;
          selected.setAttribute('aria-pressed', 'false');
        }
        cell.tabIndex = 0;
        cell.setAttribute('aria-pressed', 'true');
        selected = cell;
        state.timelineIdx = idx;
        updateTimelineReadout();
      });
      grid.append(cell);
    });
    if (selected) stage.scrollTop = selected.offsetTop - stage.clientHeight / 2;
  }

  function renderHeatmapSvg(stage, items) {
    const ct = getChartTheme();
    if (!items.length) return;
    const peakCount = Math.max(1, ...items.map((d) => d.count));
    const startOffset = (parseIsoDate(items[0].iso).getUTCDay() + 6) % 7;
    const cols = Math.ceil((startOffset + items.length) / 7);
    const cell = 12.5;
    const gap = 2.8;
    const step = cell + gap;
    const padL = 28;
    const padT = 22;
    const W = padL + cols * step + 10;
    const H = padT + 7 * step + 10;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'svg-heatmap', role: 'img', 'aria-label': '296 天日历热力图' }, stage);

    ['一', '', '三', '', '五', '', '日'].forEach((lbl, r) => {
      if (!lbl) return;
      const t = svgEl('text', { x: padL - 6, y: padT + r * step + cell * 0.78, 'text-anchor': 'end', fill: ct.muted, 'font-size': 9.5, 'font-weight': 700 }, svg);
      t.textContent = lbl;
    });

    let lastMonth = '';
    items.forEach((d, idx) => {
      const slot = startOffset + idx;
      const col = Math.floor(slot / 7);
      const row = slot % 7;
      const x = padL + col * step;
      const y = padT + row * step;
      const m = d.date.slice(5, 7);
      if (m !== lastMonth && (idx === 0 || row === 0 || d.date.endsWith('.01'))) {
        lastMonth = m;
        const mt = svgEl('text', { x, y: padT - 7, fill: ct.ink, 'font-size': 9.5, 'font-weight': 800 }, svg);
        mt.textContent = `${Number(m)}月`;
      }

      const isPeak = d.count === peakCount && peakCount > 0;
      const isSel = idx === state.timelineIdx;
      const fill = isPeak ? ct.peak : ct.heatColors[Math.max(0, Math.min(4, d.level || 0))];
      const rect = svgEl('rect', {
        x, y, width: cell, height: cell, rx: 1.5,
        fill,
        stroke: isSel ? ct.ink : (d.count === 0 ? ct.emptyCellStroke : ct.filledCellStroke),
        'stroke-width': isSel ? 2.4 : 0.9,
        class: 'svg-cell'
      }, svg);
      const title = svgEl('title', {}, rect);
      title.textContent = `${d.date} (${d.weekday}): ${fmt(d.count)} 条 / ${fmt(d.members)} 位账号`;
      rect.addEventListener('click', () => { state.timelineIdx = idx; renderTimelineSection(); });
    });
  }

  function renderDayParts(meta, summary) {
    const ct = getChartTheme();
    const peakH = state.hourlySeries.reduce((best, cur) => (cur.count > best.count ? cur : best), state.hourlySeries[0]);
    const hh = String(peakH.hour).padStart(2, '0');
    const nh = String((peakH.hour + 1) % 24).padStart(2, '0');
    const nightTotal = state.dayParts[0].count;

    const partsHtml = state.dayParts.map((p, idx) => `
      <div>
        <div class="daypart-row-head">
          <span><span class="daypart-name">${escapeHtml(p.label)}</span><span class="daypart-range">${escapeHtml(p.range)}</span></span>
          <span class="daypart-pct">${p.pct.toFixed(1)}%</span>
        </div>
        ${buildInlineBarSvg(Math.min(100, p.pct * 1.6), ct.dayPartColors[idx], 13, 1)}
      </div>
    `).join('');

    document.getElementById('dayPartsContent').innerHTML = `
      <div class="daypart-list">${partsHtml}</div>
      <div class="daypart-summary">
        <span>最活跃整点小时（22 时单小时几乎追平凌晨 6 小时 ${fmt(nightTotal)} 条）</span>
        <strong>${hh}:00 – ${nh}:00 · ${fmt(peakH.count)} 条</strong>
        <span>00 时段亦有 <b>${fmt(state.hourlySeries[0].count)}</b> 条</span>
      </div>
      <div class="streak-callout">
        <strong>${fmt(summary.longest_streak)} 天连续不断档</strong>
        <span>${escapeHtml(meta.streak_start)} — ${escapeHtml(meta.streak_end)} 每天都有人说话；全年仅 ${meta.silent_dates.map((d) => d.replace('-', '.')).join('、')} 三天空缺。</span>
      </div>
    `;
  }

  function renderMonthlyTableAndRenames() {
    const { months, peak_hours: peakHours, renames } = state.data;

    document.getElementById('monthlyTableWrap').innerHTML = `
      <table class="imas-table">
        <thead>
          <tr>
            <th>月份</th>
            <th>消息总数</th>
            <th>发言账号</th>
            <th>满百账号</th>
            <th>Vivo Walker</th>
            <th>其余（含无署名）</th>
            <th>日均</th>
          </tr>
        </thead>
        <tbody>
          ${months.map((m) => `
            <tr>
              <td><strong>${escapeHtml(m.month)}</strong></td>
              <td><strong>${fmt(m.messages)}</strong></td>
              <td>${fmt(m.accounts)}</td>
              <td>${fmt(m.at_least_100)}</td>
              <td>${fmt(m.vivo)}</td>
              <td>${fmt(m.other)}</td>
              <td>${m.daily_avg.toFixed(1)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    document.getElementById('renameCountPill').textContent = `${fmt(renames.length)} 次`;
    document.getElementById('renamePeaksContent').innerHTML = `
      <div class="rename-peaks-grid">
        ${peakHours.map((ph, idx) => `
          <div class="rename-peak-box ${idx === 1 ? 'is-second' : ''}">
            <div class="rename-peak-head">
              <span class="rename-peak-time">${escapeHtml(ph.hour.slice(5))}:00 整点高峰</span>
              <span class="rename-peak-stat">${fmt(ph.messages)} 条 · ${fmt(ph.accounts)} 人</span>
            </div>
            <div class="rename-peak-name">${escapeHtml(ph.rename_time)} 改名 → ${escapeHtml(ph.rename_to)}</div>
            <p class="rename-peak-desc">${escapeHtml(ph.note)}</p>
          </div>
        `).join('')}
      </div>
    `;

    const highlightTimes = new Set(['08-18 20:14:26', '11-11 11:30:20', '12-22 00:11:27']);
    document.getElementById('renameTimeline').innerHTML = renames.map((r, idx) => {
      const isHl = highlightTimes.has(r.time);
      const fastTag = r.time === '11-11 11:30:20'
        ? '<span class="rename-fast-tag">18 秒极速修正</span>'
        : r.time === '12-22 00:11:27'
          ? '<span class="rename-fast-tag">年末定格</span>'
          : '';
      return `
        <div class="rename-item ${isHl ? 'is-highlight' : ''}">
          <span class="rename-idx">#${idx + 1}</span>
          <span class="rename-time">${escapeHtml(r.time)}</span>
          <span class="rename-title">${escapeHtml(r.name)}${fastTag}</span>
        </div>
      `;
    }).join('');
  }

  // ===== 04 // Interaction, Kinds & Top 5 Stickers =====
  function memberById(id) {
    return state.memberById.get(id) || { id, name: id, source: 'quote' };
  }

  function getFilteredPairs() {
    const tokens = state.pairSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return state.pairs.filter((p) => {
      if (state.mutualOnly && !p.mutual) return false;
      if (!tokens.length) return true;
      const mA = memberById(p.a);
      const mB = memberById(p.b);
      const textA = [mA.name, ...(mA.aliases || [])].join(' ').toLowerCase();
      const textB = [mB.name, ...(mB.aliases || [])].join(' ').toLowerCase();
      if (tokens.length === 1) return textA.includes(tokens[0]) || textB.includes(tokens[0]);
      return (textA.includes(tokens[0]) && textB.includes(tokens[1])) ||
             (textA.includes(tokens[1]) && textB.includes(tokens[0]));
    });
  }

  function renderInteractionSection() {
    const filtered = getFilteredPairs();
    document.getElementById('pairMatchCount').textContent = `${fmt(filtered.length)} 组`;

    const focalPair = filtered.find((p) => pairKeyOf(p) === state.selectedPairKey) ||
                      state.pairs.find((p) => pairKeyOf(p) === state.selectedPairKey) ||
                      filtered[0] || state.pairs[0] || null;
    if (focalPair) state.selectedPairKey = pairKeyOf(focalPair);

    const perPage = 5;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (state.pairPage > totalPages) state.pairPage = totalPages;
    const pageItems = filtered.slice((state.pairPage - 1) * perPage, state.pairPage * perPage);

    const listEl = document.getElementById('pairRankList');
    if (!pageItems.length) {
      listEl.innerHTML = '<div class="empty-inline">没有符合筛选条件的引用搭档</div>';
    } else {
      listEl.innerHTML = pageItems.map((p) => {
        const mA = memberById(p.a);
        const mB = memberById(p.b);
        const isSel = focalPair && pairKeyOf(p) === pairKeyOf(focalPair);
        return `
          <button type="button" class="pair-row ${isSel ? 'is-selected' : ''}" data-pair-key="${escapeHtml(pairKeyOf(p))}">
            <div class="pair-names">
              <div class="pair-title">
                <span>${displayNameHtml(mA, 11)}</span>
                <span style="color:var(--coral)">⇄</span>
                <span>${displayNameHtml(mB, 11)}</span>
              </div>
              <div class="pair-dir">${escapeHtml(shortLabel(mA.name, 8))}→${p.a_to_b} · ${escapeHtml(shortLabel(mB.name, 8))}→${p.b_to_a}</div>
            </div>
            <div class="pair-right">
              <span class="pair-total">${fmt(p.total)}</span>
              ${p.mutual ? '<span class="mutual-badge">双向互引</span>' : ''}
            </div>
          </button>
        `;
      }).join('');
    }

    document.getElementById('pairPageInfo').textContent = `${state.pairPage} / ${totalPages}`;
    document.getElementById('pairPrevBtn').disabled = state.pairPage <= 1;
    document.getElementById('pairNextBtn').disabled = state.pairPage >= totalPages;

    renderNetworkGraphSvg(focalPair);
    renderRecordsKindsAndStickers();
  }

  function renderNetworkGraphSvg(focalPair) {
    const ct = getChartTheme();
    const stage = document.getElementById('networkSvgStage');
    const summaryEl = document.getElementById('networkPairSummary');
    stage.innerHTML = '';

    if (!focalPair) {
      stage.innerHTML = '<div class="empty-inline">暂无可展示的引用关系</div>';
      summaryEl.textContent = '无选中搭档';
      return;
    }

    const p1 = focalPair.a;
    const p2 = focalPair.b;
    const neighborWeight = new Map();
    state.pairs.forEach((edge) => {
      const has1 = edge.a === p1 || edge.b === p1;
      const has2 = edge.a === p2 || edge.b === p2;
      if (!has1 && !has2) return;
      const other1 = edge.a === p1 ? edge.b : edge.a;
      if (has1 && other1 !== p2) neighborWeight.set(other1, (neighborWeight.get(other1) || 0) + edge.total);
      const other2 = edge.a === p2 ? edge.b : edge.a;
      if (has2 && other2 !== p1) neighborWeight.set(other2, (neighborWeight.get(other2) || 0) + edge.total);
    });

    const neighbors = [...neighborWeight.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => id);

    const nodeIds = new Set([p1, p2, ...neighbors]);
    const mobile = mobileCharts.matches;
    const W = mobile ? 320 : 560;
    const H = mobile ? 360 : 330;
    const pos = new Map();
    pos.set(p1, { x: mobile ? 76 : 185, y: mobile ? 164 : 165, main: true });
    pos.set(p2, { x: mobile ? 244 : 375, y: mobile ? 164 : 165, main: true });

    const ringCoords = mobile ? [
      { x: 54, y: 47 }, { x: 160, y: 32 }, { x: 266, y: 47 },
      { x: 54, y: 284 }, { x: 160, y: 296 }, { x: 266, y: 284 }
    ] : [
      { x: 96, y: 66 }, { x: 280, y: 50 }, { x: 464, y: 66 },
      { x: 96, y: 264 }, { x: 280, y: 280 }, { x: 464, y: 264 }
    ];
    neighbors.forEach((id, i) => pos.set(id, { ...ringCoords[i], main: false }));

    const edges = state.pairs.filter((e) => nodeIds.has(e.a) && nodeIds.has(e.b)).slice(0, 18);
    const maxEdge = Math.max(1, ...edges.map((e) => e.total));
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '跨账号引用关系网络图' }, stage);

    edges.forEach((e) => {
      const a = pos.get(e.a);
      const b = pos.get(e.b);
      const isFocal = pairKeyOf(e) === pairKeyOf(focalPair);
      const sw = 1.6 + (e.total / maxEdge) * 6.5;

      svgEl('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: isFocal ? ct.peak : ct.edgeMuted,
        'stroke-width': isFocal ? Math.max(4, sw) : sw,
        'stroke-opacity': isFocal ? 0.95 : 0.6,
        'stroke-linecap': 'round'
      }, svg);

      const hit = svgEl('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: 'transparent', 'stroke-width': mobile ? 23 : 15, class: 'net-edge-hit'
      }, svg);
      const title = svgEl('title', {}, hit);
      title.textContent = `${displayNamePlain(memberById(e.a))} ⇄ ${displayNamePlain(memberById(e.b))}: ${e.total} 次（点击切换搭档）`;
      hit.addEventListener('click', () => {
        state.selectedPairKey = pairKeyOf(e);
        renderInteractionSection();
      });
    });

    svgEl('rect', { x: W / 2 - (mobile ? 32 : 28), y: mobile ? 151 : 152, width: mobile ? 64 : 56, height: mobile ? 26 : 24, rx: 3, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.8 }, svg);
    const midText = svgEl('text', { x: W / 2, y: mobile ? 169 : 168.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': mobile ? 15 : 12.5, 'font-weight': 900 }, svg);
    midText.textContent = `${focalPair.total}次`;

    [...nodeIds].forEach((id) => {
      const p = pos.get(id);
      const m = memberById(id);
      const r = mobile ? (p.main ? 35 : 26) : (p.main ? 28 : 20);
      const fullName = displayNamePlain(m);
      const shortName = shortLabel(fullName, 9);

      const gNode = svgEl('g', {}, svg);
      const avatarG = svgEl('g', { class: 'net-node-avatar' }, gNode);
      svgEl('circle', {
        cx: p.x, cy: p.y, r,
        fill: avatarColor(id),
        stroke: p.main ? ct.peak : ct.border,
        'stroke-width': p.main ? 3.2 : 2
      }, avatarG);
      const initT = svgEl('text', {
        x: p.x, y: p.y + (p.main ? 6 : 5),
        'text-anchor': 'middle', fill: '#FFFFFF',
        'font-size': p.main ? 18 : 13, 'font-weight': 900,
        'pointer-events': 'none'
      }, avatarG);
      initT.textContent = initialChar(m.name);
      const aTitle = svgEl('title', {}, avatarG);
      aTitle.textContent = `点击筛选「${fullName}」`;
      avatarG.addEventListener('click', () => {
        state.pairSearch = m.name;
        state.pairPage = 1;
        const input = document.getElementById('pairSearchInput');
        const clear = document.getElementById('pairSearchClear');
        if (input) input.value = m.name;
        if (clear) clear.hidden = false;
        renderInteractionSection();
      });

      const estW = Array.from(shortName).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 127 ? 11.5 : 6.8), 16);
      const pillW = mobile ? (p.main ? 136 : 96) : Math.min(132, Math.max(54, Math.ceil(estW)));
      const pillY = p.y + r + 5;
      const labelG = svgEl('g', { class: 'net-node-label' }, gNode);
      svgEl('rect', {
        x: p.x - pillW / 2, y: pillY, width: pillW, height: mobile ? 28 : 19, rx: 2,
        fill: p.main ? ct.labelBgMain : ct.labelBgSub,
        stroke: ct.border, 'stroke-width': 1.4
      }, labelG);
      const lText = svgEl('text', {
        x: p.x, y: pillY + (mobile ? 19 : 13.5),
        'text-anchor': 'middle', fill: ct.ink,
        'font-size': mobile ? 13.5 : 10.5, 'font-weight': 800
      }, labelG);
      lText.textContent = shortName;
      if (mobile) {
        const chars = Array.from(shortName);
        while (chars.length > 1 && lText.getComputedTextLength() > pillW - 10) {
          chars.pop();
          lText.textContent = chars.join('') + '…';
        }
      }
      const lTitle = svgEl('title', {}, labelG);
      lTitle.textContent = `打开「${fullName}」的个人年报`;
      labelG.addEventListener('click', () => openPersonalDialog(id));
    });

    const mA = memberById(focalPair.a);
    const mB = memberById(focalPair.b);
    const shareOfCross = (focalPair.total / (state.data.summary.cross_quotes || 1)) * 100;
    summaryEl.innerHTML = `
      <span>
        <strong>${displayNameHtml(mA)}</strong> → ${focalPair.a_to_b} 次 ·
        <strong>${displayNameHtml(mB)}</strong> → ${focalPair.b_to_a} 次
      </span>
      <span style="display:inline-flex;align-items:center;gap:8px">
        <span>合计 <strong style="color:var(--coral)">${fmt(focalPair.total)}</strong> 次（占跨账号引用 ${shareOfCross.toFixed(1)}%）</span>
        ${focalPair.mutual ? '<span class="mutual-badge">双向互引</span>' : ''}
      </span>
    `;
  }

  function renderRecordsKindsAndStickers() {
    const { summary, top_stickers: topStickers } = state.data;
    const ct = getChartTheme();
    const missingStickers = summary.kinds.emoji - summary.identified_stickers;

    document.getElementById('groupRecordsGrid').innerHTML = [
      ['跨账号引用', fmt(summary.cross_quotes), `匹配 ${fmt(summary.matched_quotes)} / 总 ${fmt(summary.kinds.quote)} · 自引 ${fmt(summary.self_quotes)}`],
      ['连续复读串数', fmt(summary.chains), '相邻同正文或同路径表情 ≥2 账号'],
      ['动画表情总数', fmt(summary.kinds.emoji), `占比 ${((summary.kinds.emoji / summary.messages) * 100).toFixed(1)}% · ${fmt(summary.unique_sticker_paths)} 路径 / ${fmt(missingStickers)} 缺路径`],
      ['图片消息条数', fmt(summary.kinds.image), `占比 ${((summary.kinds.image / summary.messages) * 100).toFixed(1)}% · 不代表独立图片数`]
    ].map(([l, v, s]) => `
      <div class="record-tile">
        <div class="record-tile-label">${escapeHtml(l)}</div>
        <div class="record-tile-val">${escapeHtml(v)}</div>
        <div class="record-tile-sub">${escapeHtml(s)}</div>
      </div>
    `).join('');

    const k = summary.kinds;
    const otherKeys = Object.keys(k).filter((key) => !['text', 'emoji', 'image', 'quote'].includes(key));
    const otherTotal = otherKeys.reduce((s, key) => s + (k[key] || 0), 0);
    const total = summary.messages || 1;
    const segments = [
      { label: '纯文本', value: k.text || 0, color: ct.donutColors[0] },
      { label: '动画表情', value: k.emoji || 0, color: ct.donutColors[1] },
      { label: '图片', value: k.image || 0, color: ct.donutColors[2] },
      { label: '引用', value: k.quote || 0, color: ct.donutColors[3] },
      { label: '其他类型', value: otherTotal, color: ct.donutColors[4] }
    ];

    const r = 64;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const circlesHtml = segments.map((seg) => {
      const len = (seg.value / total) * circ;
      const html = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${seg.color}" stroke-width="28"
        stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"
        transform="rotate(-90 90 90)"/>`;
      offset += len;
      return html;
    }).join('');

    document.getElementById('kindsBreakdownContent').innerHTML = `
      <svg class="emoji-donut-svg" viewBox="0 0 180 180" role="img" aria-label="全群消息类型环形图">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="${ct.track}" stroke-width="28"/>
        ${circlesHtml}
        <circle cx="90" cy="90" r="78" fill="none" stroke="${ct.border}" stroke-width="2"/>
        <circle cx="90" cy="90" r="50" fill="${ct.cardBg}" stroke="${ct.border}" stroke-width="2"/>
        <text x="90" y="88" text-anchor="middle" fill="${ct.ink}" font-size="21" font-weight="900" font-style="italic">${fmt(summary.messages)}</text>
        <text x="90" y="106" text-anchor="middle" fill="${ct.muted}" font-size="11" font-weight="700">有效消息</text>
      </svg>
      <div class="emoji-legend-list">
        ${segments.map((s) => `
          <div class="emoji-legend-item">
            <span class="emoji-legend-name"><span class="heat-swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>
            <span class="emoji-legend-val">${fmt(s.value)} <small style="font-size:11px;color:var(--ink-muted)">(${((s.value / total) * 100).toFixed(1)}%)</small></span>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('kindsOtherPills').innerHTML = otherKeys
      .sort((a, b) => (k[b] || 0) - (k[a] || 0))
      .map((key) => `<span class="kind-mini-pill">${escapeHtml(KIND_LABELS[key] || key)}<strong>${fmt(k[key])}</strong></span>`)
      .join('');

    // Top 5 Stickers (Path-based, no fabricated image thumbnails)
    const maxS = topStickers[0]?.messages || 1;
    document.getElementById('stickersHeaderHint').textContent =
      `冠军单张 ${fmt(maxS)} 次 · 超过半数发言者（${topStickers[0].accounts}/${summary.accounts} 人）用过`;

    document.getElementById('topStickersGrid').innerHTML = topStickers.map((st) => {
      const pct = (st.messages / maxS) * 100;
      return `
        <div class="imas-sticker-tile is-r${st.rank}">
          <div class="imas-sticker-head">
            <span class="imas-sticker-badge">TOP #${st.rank}</span>
            <span class="imas-sticker-dates">${escapeHtml(st.first)} – ${escapeHtml(st.last)}</span>
          </div>
          <div class="imas-sticker-count">${fmt(st.messages)}<small>次</small></div>
          <div class="imas-sticker-sub">${fmt(st.accounts)} 个账号 · ${fmt(st.active_days)} 天</div>
          ${buildInlineBarSvg(pct, st.rank === 1 ? ct.peak : ct.primary, 9, 1)}
        </div>
      `;
    }).join('');
  }

  // ===== 05 // Topics, Phrases & Audit =====
  function renderKeywordsSection() {
    const view = state.kwView;
    const ct = getChartTheme();
    const { topics, phrases, repeat_highlights: repeatHl, members, summary } = state.data;

    document.querySelectorAll('#keywordViewTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.kwView === view;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    const sortTabs = document.getElementById('topicSortTabs');
    sortTabs.hidden = view !== 'topics';
    sortTabs.querySelectorAll('[data-topic-sort]').forEach((btn) => {
      const act = btn.dataset.topicSort === state.topicSort;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-pressed', String(act));
    });

    const content = document.getElementById('keywordsViewContent');

    if (view === 'topics') {
      const sortKey = state.topicSort;
      const sorted = [...topics].sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0) || b.active_days - a.active_days);
      const maxVal = sorted[0]?.[sortKey] || 1;
      content.innerHTML = `
        <div class="topic-grid">
          ${sorted.map((t, idx) => {
            const val = t[sortKey] || 0;
            const pct = (val / maxVal) * 100;
            const mainDisplay = sortKey === 'active_days'
              ? `${fmt(t.active_days)}<small>天 · ${fmt(t.messages)} 条</small>`
              : `${fmt(t.messages)}<small>条 · ${fmt(t.active_days)} 天</small>`;
            return `
              <div class="topic-row ${idx < 3 ? 'is-top' : ''}">
                <div class="topic-row-top">
                  <span class="topic-name-wrap">
                    <span class="topic-rank">#${idx + 1}</span>
                    <span class="topic-name">${escapeHtml(t.keyword)}</span>
                  </span>
                  <span class="topic-stats-main">${mainDisplay}</span>
                </div>
                ${buildInlineBarSvg(pct, idx === 0 ? ct.peak : ct.primary, 9, 1)}
                <div class="topic-meta">
                  <span>${fmt(t.accounts)} 位账号提及</span>
                  <span class="topic-peak-pill">峰值 ${escapeHtml(t.peak_date)}（${fmt(t.peak_count)} 条）</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <p class="chart-caption">选定关键词列表（非穷尽榜单）。去链接后逐条正则匹配，每词每条最多计一次，Live 与 iM@S 忽略大小写并限制两侧英文字母。各词可重叠，不能相加计算 IP 讨论占比；「会长」存在多义词歧义，不直接作为角色人气排行。</p>
      `;
    } else if (view === 'phrases') {
      const maxP = phrases[0]?.messages || 1;
      content.innerHTML = `
        <div class="phrase-grid">
          ${phrases.map((p, idx) => {
            const pct = (p.messages / maxP) * 100;
            const extraBadge = p.phrase === '到底有多强'
              ? '<span class="topic-peak-pill">09-03 单日占 7 / 11 次</span>'
              : p.phrase === '吓哭了'
                ? '<span class="topic-peak-pill">日常高频 · 单日最多 4 次</span>'
                : '';
            return `
              <div class="imas-phrase-row">
                <div class="imas-phrase-top">
                  <span class="imas-phrase-word"><span class="topic-rank">#${idx + 1}</span> 「${escapeHtml(p.phrase)}」</span>
                  <span class="imas-phrase-count">${fmt(p.messages)} 次</span>
                </div>
                ${buildInlineBarSvg(pct, idx === 0 ? ct.peak : ct.secondary, 8, 1)}
                <div class="imas-phrase-meta">
                  <span>${fmt(p.accounts)} 人 · ${fmt(p.active_days)} 天 · ${escapeHtml(p.first)} – ${escapeHtml(p.last)}</span>
                  ${extraBadge}
                </div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="repeat-highlights-box">
          <div class="repeat-highlights-head">连续复读名场面（全年共 ${fmt(summary.chains)} 串复读）</div>
          <div class="repeat-highlights-grid">
            ${repeatHl.map((hl) => `
              <div class="repeat-hl-tile">
                <span class="repeat-hl-date">${escapeHtml(hl.date)}</span>
                <strong>${escapeHtml(hl.title)}</strong>
                <p>${escapeHtml(hl.detail)}</p>
              </div>
            `).join('')}
          </div>
        </div>
        <p class="chart-caption">短句为去除首尾空白后的整条完整精确匹配（选定短句，非穷尽榜单）。首见与末见仅代表本导出区间内首次与末次出现。</p>
      `;
    } else {
      content.innerHTML = `
        <p class="chart-caption" style="margin-top:0;margin-bottom:10px">点击任意群友行可直接打开其个人年报。21 人匹配引用中的最后一条非空显示名；5 人带 <code>*</code> 为仅导出显示名（<code>source=export</code>）。</p>
        <div class="audit-table-wrap">
          <table class="imas-table">
            <thead>
              <tr>
                <th>#</th>
                <th>展示名</th>
                <th>来源</th>
                <th>最近引用日期</th>
                <th>引用中出现过的历史昵称</th>
                <th>消息</th>
              </tr>
            </thead>
            <tbody>
              ${members.map((m) => `
                <tr class="is-clickable" data-open-member="${escapeHtml(m.id)}">
                  <td>#${m.rank}</td>
                  <td><strong>${displayNameHtml(m)}</strong></td>
                  <td>${m.source === 'export' ? '<span class="export-pill">仅导出名*</span>' : '引用匹配'}</td>
                  <td>${m.last_evidence ? escapeHtml(m.last_evidence.slice(0, 10)) : '仅导出显示名'}</td>
                  <td class="cell-wrap">${m.aliases.length ? escapeHtml(m.aliases.join('、')) : '—'}</td>
                  <td><strong>${fmt(m.messages)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <h4 class="audit-section-subhead">无发送者 ID 记录（共 ${summary.unknown.length} 条，仅计入群总量）</h4>
        <div class="audit-table-wrap">
          <table class="imas-table">
            <thead>
              <tr>
                <th>时间（香港时间）</th>
                <th>类型</th>
              </tr>
            </thead>
            <tbody>
              ${summary.unknown.map((u) => `
                <tr>
                  <td>${escapeHtml(u.time)}</td>
                  <td>${escapeHtml(UNKNOWN_KIND_LABELS[u.kind] || u.kind)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  // ===== Dialog: Personal Recap & PNG Export =====
  function openPersonalDialog(memberId = null, sortMetric = null) {
    if (sortMetric && METRIC_META[sortMetric]) {
      state.personalSort = sortMetric;
    }
    if (memberId && state.memberById.has(memberId)) {
      state.personalView = 'detail';
      state.personalMemberId = memberId;
    } else {
      state.personalView = 'list';
      state.personalMemberId = null;
    }
    renderPersonalDialog();
    const dlg = document.getElementById('personalDialog');
    if (!dlg.open) dlg.showModal();
    document.getElementById('personalDialogBody').scrollTop = 0;
  }

  function buildMemberMixSvg(m) {
    const ct = getChartTheme();
    const total = Math.max(1, m.messages);
    const textOther = Math.max(0, m.messages - m.stickers - m.images - m.quotes);
    const parts = [
      { label: '纯文本及其他', val: textOther, color: ct.primary },
      { label: '动画表情', val: m.stickers, color: ct.peak },
      { label: '图片', val: m.images, color: ct.secondary },
      { label: '发出引用', val: m.quotes, color: ct.yellow }
    ];
    const W = 560;
    const H = 26;
    let x = 1;
    const usable = W - 2;
    const rects = parts.map((p) => {
      const pw = (p.val / total) * usable;
      if (pw <= 0.2) return '';
      const r = `<rect x="${x.toFixed(1)}" y="1" width="${pw.toFixed(1)}" height="${H - 2}" fill="${p.color}" stroke="${ct.border}" stroke-width="1.2"/>`;
      x += pw;
      return r;
    }).join('');
    const legend = parts.map((p) => `
      <span class="mix-legend-item">
        <span class="heat-swatch" style="background:${p.color}"></span>
        <span>${escapeHtml(p.label)} ${fmt(p.val)}（${((p.val / total) * 100).toFixed(1)}%）</span>
      </span>
    `).join('');
    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="个人消息构成条形图">
        <rect x="1" y="1" width="${usable}" height="${H - 2}" fill="${ct.track}" stroke="${ct.border}" stroke-width="1.2"/>
        ${rects}
      </svg>
      <div class="mix-legend">${legend}</div>
    `;
  }

  async function savePersonalPng(button, m) {
    const label = button.querySelector('span');
    button.disabled = true;
    label.textContent = '正在生成…';
    try {
      const loadLogo = async (src) => {
        try {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        } catch {
          return null;
        }
      };
      const [society, kirameki] = await Promise.all([
        loadLogo('../../assets/thumbs/soc-logo.webp'),
        loadLogo('../../assets/thumbs/jong-logo.webp')
      ]);

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1600;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);

      const ct = getChartTheme();
      const blue = ct.isDark ? '#3D3AC4' : '#2D2AC2';
      const textBlue = ct.primary;
      const yellow = ct.yellow;
      const paper = ct.isDark ? '#0E0F16' : '#FAF8F4';
      const panelBg = ct.cardBg;
      const ink = ct.ink;
      const darkInk = ct.darkInk;
      const shadowInk = ct.isDark ? '#05050A' : '#111114';
      const borderInk = ct.border;
      const headerBg = ct.isDark ? '#0B0C13' : '#111114';
      const dotColor = ct.isDark ? '#2E344E' : '#D3CFC8';
      const peakColor = ct.peak;

      const rect = (x, y, w, h, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
      };
      const text = (value, x, y, size, color = ink, width = 480, weight = 800) => {
        ctx.font = `${weight} ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        ctx.fillStyle = color;
        const chars = Array.from(String(value));
        let end = chars.length;
        while (end && ctx.measureText(chars.slice(0, end).join('')).width > width - 2) end--;
        const line = chars.slice(0, end).join('') + (end < chars.length ? '…' : '');
        ctx.fillText(line, x, y, width);
      };
      const panel = (y, height, color = panelBg) => {
        rect(28, y + 4, 492, height, shadowInk);
        rect(24, y, 492, height, borderInk);
        rect(26, y + 2, 488, height - 4, color);
      };

      // Paper + manga halftone dots
      rect(0, 0, 540, 800, paper);
      for (let y = 4; y < 800; y += 10) {
        for (let x = 4; x < 540; x += 10) rect(x, y, 1, 1, dotColor);
      }

      // Header bar
      rect(0, 0, 540, 65, headerBg);
      if (society && kirameki) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(146, 0);
        ctx.lineTo(132, 65);
        ctx.lineTo(0, 65);
        ctx.closePath();
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.drawImage(society, 10, 8, 46, 48);
        text('×', 58, 39, 16, darkInk);
        ctx.drawImage(kirameki, 74, 5, 53, 53);
        text('im@s @ HKU / 2026', 155, 40, 19, yellow, 195);
        text('个人年报 // Gong Cha?', 356, 39, 14, '#fff', 174);
      } else {
        text('im@s @ HKU  /  2026 个人年报', 24, 41, 20, yellow, 350);
        text('Gong Cha?', 410, 40, 16, '#fff', 110);
      }

      // Hero identity panel
      panel(85, 118, yellow);
      rect(42, 103, 82, 82, darkInk);
      rect(45, 106, 76, 76, avatarColor(m.id));
      ctx.font = '900 36px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(initialChar(m.name), 83, 157);
      ctx.textAlign = 'left';

      const sharePct = (m.messages / state.data.summary.messages) * 100;
      text(displayNamePlain(m), 143, 134, 25, darkInk, 352);
      text(`发言第 #${m.rank} 名   /   占全群 ${sharePct.toFixed(2)}%`, 144, 168, 15, darkInk, 352);
      if (m.source === 'export') {
        text('* 仅导出显示名（source=export）', 144, 190, 12, '#7A1A1A', 350, 700);
      }

      // 9-cell verified metrics panel
      panel(222, 198);
      const metrics = [
        ['发言条数', m.messages], ['活跃天数', m.active_days], ['最长连续天数', m.longest_streak],
        ['动画表情', m.stickers], ['图片消息', m.images], ['发出引用', m.quotes],
        ['凌晨 0–6 时', m.night], ['发起复读', m.initiated], ['跟读次数', m.followed]
      ];
      for (const i of [1, 2]) {
        rect(24 + i * 164, 222, 1, 198, ct.isDark ? borderInk : ink);
        rect(24, 222 + i * 66, 492, 1, ct.isDark ? borderInk : ink);
      }
      metrics.forEach(([title, value], i) => {
        const x = 40 + (i % 3) * 164;
        const y = 244 + Math.floor(i / 3) * 66;
        text(title, x, y, 13);
        text(fmt(value), x, y + 31, 25, i ? textBlue : peakColor, 134);
      });

      // Verified message mix bar panel (zero fabricated hourly data!)
      panel(439, 150);
      text('个人消息类型构成', 42, 470, 17);
      text(`共 ${fmt(m.messages)} 条`, 380, 470, 14, peakColor, 120);
      const total = Math.max(1, m.messages);
      const textOther = Math.max(0, m.messages - m.stickers - m.images - m.quotes);
      const mix = [
        { label: '文本/其他', val: textOther, color: textBlue },
        { label: '表情', val: m.stickers, color: peakColor },
        { label: '图片', val: m.images, color: ct.secondary },
        { label: '引用', val: m.quotes, color: yellow }
      ];
      let bx = 42;
      const bw = 456;
      rect(42, 488, bw, 28, ct.track);
      mix.forEach((seg) => {
        const w = (seg.val / total) * bw;
        if (w > 0.5) rect(bx, 488, w, 28, seg.color);
        bx += w;
      });
      ctx.strokeStyle = borderInk;
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 488, bw, 28);
      mix.forEach((seg, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const lx = 42 + col * 232;
        const ly = 540 + row * 24;
        rect(lx, ly - 10, 10, 10, seg.color);
        text(`${seg.label} ${fmt(seg.val)} (${((seg.val / total) * 100).toFixed(1)}%)`, lx + 16, ly, 13, ink, 212, 700);
      });

      // Partners & aliases panel
      panel(608, 132, blue);
      const partners = (state.partnersById.get(m.id) || []).slice(0, 3);
      text('常引用搭档 Top 3（跨账号引用）', 42, 638, 14, yellow);
      if (partners.length) {
        partners.forEach((pt, i) => {
          const pm = memberById(pt.id);
          text(displayNamePlain(pm), 42 + 154 * i, 667, 15, '#fff', 144);
          text(`${fmt(pt.count)} 次`, 42 + 154 * i, 688, 13, yellow, 144, 700);
        });
      } else {
        text('暂无跨账号引用记录', 42, 668, 15, '#fff');
      }
      const aliasLine = m.aliases.length > 1
        ? `曾用引用名：${m.aliases.join(' / ')}`
        : m.last_evidence
          ? `最近引用核对日期：${m.last_evidence.slice(0, 10)}`
          : '昵称来源：导出显示名（*）';
      text(aliasLine, 42, 722, 12.5, '#E6E8FF', 456, 700);

      // Footer
      const meta = state.data.meta;
      text(`${meta.start_date}  —  ${meta.end_date}`, 25, 778, 14, ink);
      text('IM@S @ HKU  /  ACAHKU', 340, 778, 13, ink, 178);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG encoding failed');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `IMAS-HKU-2026-第${m.rank}名.png`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      label.textContent = '保存总结图片 ↓';
    } catch {
      label.textContent = '保存失败，点击重试';
    } finally {
      button.disabled = false;
    }
  }

  function renderPersonalDialog() {
    const { members, summary } = state.data;
    const listView = document.getElementById('personalListView');
    const detailView = document.getElementById('personalDetailView');

    document.querySelectorAll('#personalSortTabs .skew-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sortMetric === state.personalSort);
    });

    if (state.personalView === 'detail' && state.personalMemberId && state.memberById.has(state.personalMemberId)) {
      listView.hidden = true;
      detailView.hidden = false;
      const m = state.memberById.get(state.personalMemberId);
      const sharePct = (m.messages / summary.messages) * 100;
      const partners = (state.partnersById.get(m.id) || []).slice(0, 3);

      const aliasesHtml = m.aliases.length
        ? `<div class="alias-chips">${m.aliases.map((a) => `<span class="alias-chip ${a === m.name ? 'is-current' : ''}">${escapeHtml(a)}</span>`).join('')}</div>
           <p class="chart-caption">最近引用核对日期：${escapeHtml(m.last_evidence ? m.last_evidence.slice(0, 10) : '—')}</p>`
        : '<p class="chart-caption">仅来自导出显示名（<code>source=export</code>），导出区间内无匹配引用显示名记录。</p>';

      detailView.innerHTML = `
        <div class="detail-back-row">
          <button type="button" class="skew-btn skew-btn-white" id="personalBackBtn">
            <span class="unskew">← 返回全部 26 位群友</span>
          </button>
          <button type="button" class="skew-btn skew-btn-yellow" id="savePersonalPng"><span class="unskew">保存总结图片 ↓</span></button>
        </div>
        <div class="personal-hero">
          <span class="avatar-chip" style="background:${avatarColor(m.id)}">${escapeHtml(initialChar(m.name))}</span>
          <div class="personal-hero-info">
            <div class="personal-name">${displayNameHtml(m)}${m.source === 'export' ? '<span class="export-pill">仅导出名*</span>' : ''}</div>
            <div class="personal-rank-line">im@s @ HKU · 发言第 <strong>#${m.rank}</strong> 名 · 占全群 <strong>${sharePct.toFixed(2)}%</strong></div>
          </div>
        </div>
        <div class="personal-grid-9">
          <div class="p9-cell"><span>发言条数</span><strong>${fmt(m.messages)}</strong></div>
          <div class="p9-cell"><span>活跃天数</span><strong>${fmt(m.active_days)}</strong></div>
          <div class="p9-cell"><span>最长连续天数</span><strong>${fmt(m.longest_streak)}</strong></div>
          <div class="p9-cell"><span>动画表情</span><strong>${fmt(m.stickers)}</strong></div>
          <div class="p9-cell"><span>图片消息</span><strong>${fmt(m.images)}</strong></div>
          <div class="p9-cell"><span>发出引用</span><strong>${fmt(m.quotes)}</strong></div>
          <div class="p9-cell"><span>凌晨 0–6 时</span><strong>${fmt(m.night)}</strong></div>
          <div class="p9-cell"><span>发起复读</span><strong>${fmt(m.initiated)}</strong></div>
          <div class="p9-cell"><span>跟读次数</span><strong>${fmt(m.followed)}</strong></div>
        </div>
        <div class="personal-subcard">
          <h4>个人消息类型构成</h4>
          ${buildMemberMixSvg(m)}
        </div>
        <div class="personal-subcard">
          <h4>历史引用昵称与核对来源</h4>
          ${aliasesHtml}
        </div>
        <div class="personal-subcard">
          <h4>本群常引用搭档 Top 3（跨账号引用）</h4>
          ${partners.length ? `<div class="partner-top3">${partners.map((pt) => {
            const pm = memberById(pt.id);
            return `
              <button type="button" class="partner-btn" data-jump-partner="${escapeHtml(pt.id)}">
                <span class="partner-btn-name">${displayNameHtml(pm)}</span>
                <span class="partner-btn-count">${fmt(pt.count)} 次（引 ${pt.sent} / 被引 ${pt.received}）→</span>
              </button>
            `;
          }).join('')}</div>` : '<p class="chart-caption">暂无跨账号引用记录</p>'}
        </div>
      `;
      const saveBtn = document.getElementById('savePersonalPng');
      saveBtn.addEventListener('click', () => savePersonalPng(saveBtn, m));
    } else {
      listView.hidden = false;
      detailView.hidden = true;
      const q = state.personalSearch.trim().toLowerCase();
      const sortKey = state.personalSort;
      const unit = METRIC_META[sortKey].unit;
      const items = [...members]
        .filter((m) => {
          if (!q) return true;
          const hay = [m.name, ...(m.aliases || [])].join(' ').toLowerCase();
          return hay.includes(q);
        })
        .sort((a, b) => metricValue(b, sortKey) - metricValue(a, sortKey) || a.rank - b.rank);
      document.getElementById('memberListCount').textContent = `${fmt(items.length)} 人`;
      const listEl = document.getElementById('personalMemberList');
      if (!items.length) {
        listEl.innerHTML = '<div class="empty-inline" style="grid-column:1/-1">没找到这位群友，试试昵称或历史别名吧</div>';
      } else {
        listEl.innerHTML = items.map((m, idx) => `
          <button type="button" class="member-pick-btn" data-pick-member="${escapeHtml(m.id)}">
            <span class="word-rank">#${idx + 1}</span>
            <span class="avatar-chip" style="width:28px;height:28px;font-size:12px;background:${avatarColor(m.id)}">${escapeHtml(initialChar(m.name))}</span>
            <span class="member-pick-name" title="${escapeHtml(displayNamePlain(m))}">${displayNameHtml(m)}</span>
            <span class="member-pick-val">${fmt(metricValue(m, sortKey))}<small style="font-size:10px;color:var(--ink-muted)">${escapeHtml(unit)}</small></span>
          </button>
        `).join('');
      }
    }
  }

  // ===== Event Wiring =====
  function bindEvents() {
    const themeBtn = document.getElementById('recapThemeToggleBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => window.ACA_THEME?.toggle('user'));
    }
    window.addEventListener('acahku:themechange', () => {
      if (!state.data) return;
      renderHeroAndOverview();
      renderMembersSection();
      renderTimelineSection();
      renderInteractionSection();
      renderKeywordsSection();
      const pDialog = document.getElementById('personalDialog');
      if (pDialog && pDialog.open) renderPersonalDialog();
    });

    mobileCharts.addEventListener('change', () => {
      if (state.timelineView === 'heatmap') renderTimelineSection();
      renderInteractionSection();
    });

    document.addEventListener('click', (e) => {
      const memberBtn = e.target.closest('[data-open-member]');
      if (memberBtn) {
        openPersonalDialog(memberBtn.dataset.openMember);
        return;
      }

      const pickBtn = e.target.closest('[data-pick-member]');
      if (pickBtn) {
        state.personalView = 'detail';
        state.personalMemberId = pickBtn.dataset.pickMember;
        renderPersonalDialog();
        document.getElementById('personalDialogBody').scrollTop = 0;
        return;
      }

      const jumpPartner = e.target.closest('[data-jump-partner]');
      if (jumpPartner) {
        state.personalView = 'detail';
        state.personalMemberId = jumpPartner.dataset.jumpPartner;
        renderPersonalDialog();
        document.getElementById('personalDialogBody').scrollTop = 0;
        return;
      }

      if (e.target.closest('#personalBackBtn')) {
        state.personalView = 'list';
        state.personalMemberId = null;
        renderPersonalDialog();
        document.getElementById('personalDialogBody').scrollTop = 0;
        return;
      }

      const pairRow = e.target.closest('[data-pair-key]');
      if (pairRow) {
        state.selectedPairKey = pairRow.dataset.pairKey;
        renderInteractionSection();
      }
    });

    document.getElementById('memberMetricTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-metric]');
      if (!btn || state.memberMetric === btn.dataset.metric) return;
      state.memberMetric = btn.dataset.metric;
      renderMembersSection();
    });

    document.getElementById('openAllMembersBtn').addEventListener('click', () => openPersonalDialog(null, state.memberMetric));
    document.getElementById('openPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('heroPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('memoriesPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('printRecapBtn').addEventListener('click', () => window.print());

    document.querySelectorAll('dialog.recap-dialog').forEach((dlg) => {
      dlg.querySelectorAll('[data-dialog-close]').forEach((btn) => {
        btn.addEventListener('click', () => dlg.close());
      });
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });

    document.getElementById('timelineViewTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tl-view]');
      if (!btn || state.timelineView === btn.dataset.tlView) return;
      state.timelineView = btn.dataset.tlView;
      state.timelineIdx = -1;
      renderTimelineSection();
    });

    document.getElementById('timelineJumpPeakBtn').addEventListener('click', () => {
      let best = 0;
      let maxV = -1;
      state.timelinePoints.forEach((p, i) => {
        const v = p.count ?? p.messages ?? 0;
        if (v > maxV) { maxV = v; best = i; }
      });
      state.timelineIdx = best;
      renderTimelineSection();
    });

    document.getElementById('timelineSvgStage').addEventListener('keydown', (e) => {
      if (!state.timelinePoints.length) return;
      if (e.currentTarget.classList.contains('mobile-calendar')) {
        const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!delta) return;
        e.preventDefault();
        const cells = e.currentTarget.querySelectorAll('.calendar-day');
        const next = cells[state.timelineIdx + delta];
        if (next) {
          next.click();
          next.focus();
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        state.timelineIdx = (state.timelineIdx - 1 + state.timelinePoints.length) % state.timelinePoints.length;
        renderTimelineSection();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        state.timelineIdx = (state.timelineIdx + 1) % state.timelinePoints.length;
        renderTimelineSection();
      }
    });

    const pairInput = document.getElementById('pairSearchInput');
    const pairClear = document.getElementById('pairSearchClear');
    pairInput.addEventListener('input', () => {
      state.pairSearch = pairInput.value;
      pairClear.hidden = !state.pairSearch;
      state.pairPage = 1;
      renderInteractionSection();
    });
    pairClear.addEventListener('click', () => {
      state.pairSearch = '';
      pairInput.value = '';
      pairClear.hidden = true;
      state.pairPage = 1;
      renderInteractionSection();
      pairInput.focus();
    });

    document.getElementById('mutualOnlyCheckbox').addEventListener('change', (e) => {
      state.mutualOnly = e.target.checked;
      state.pairPage = 1;
      renderInteractionSection();
    });

    document.getElementById('pairPrevBtn').addEventListener('click', () => {
      if (state.pairPage > 1) { state.pairPage -= 1; renderInteractionSection(); }
    });
    document.getElementById('pairNextBtn').addEventListener('click', () => {
      state.pairPage += 1;
      renderInteractionSection();
    });

    document.getElementById('keywordViewTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kw-view]');
      if (!btn || state.kwView === btn.dataset.kwView) return;
      state.kwView = btn.dataset.kwView;
      renderKeywordsSection();
    });

    document.getElementById('topicSortTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-topic-sort]');
      if (!btn || state.topicSort === btn.dataset.topicSort) return;
      state.topicSort = btn.dataset.topicSort;
      renderKeywordsSection();
    });

    const mSearch = document.getElementById('memberSearchInput');
    const mClear = document.getElementById('memberSearchClear');
    mSearch.addEventListener('input', () => {
      state.personalSearch = mSearch.value;
      mClear.hidden = !state.personalSearch;
      renderPersonalDialog();
    });
    mClear.addEventListener('click', () => {
      state.personalSearch = '';
      mSearch.value = '';
      mClear.hidden = true;
      renderPersonalDialog();
      mSearch.focus();
    });
    document.getElementById('personalSortTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-sort-metric]');
      if (!btn) return;
      state.personalSort = btn.dataset.sortMetric;
      renderPersonalDialog();
    });

    const anchors = [...document.querySelectorAll('.recap-anchor')];
    const sections = anchors.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          anchors.forEach((a) => a.classList.toggle('is-active', a.dataset.section === id));
        });
      }, { rootMargin: '-25% 0px -65% 0px' });
      sections.forEach((sec) => obs.observe(sec));
    }
  }

  function initChibiSnow() {
    const layer = document.querySelector('.chibi-snow');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = matchMedia('(max-width: 700px)');
    const sprites = ['weber', 'johanna', 'dora', 'nozomi-wota'];
    function populate() {
      layer.replaceChildren();
      if (reduced.matches) return;
      const count = mobile.matches ? 24 : 56;
      for (let i = 0; i < count; i++) {
        const flake = new Image();
        flake.src = '../../assets/thumbs/mascot-' + sprites[i % sprites.length] + '.webp';
        flake.alt = '';
        flake.decoding = 'async';
        const depth = Math.random();
        const duration = 36 - depth * 16;
        const phase = (i * 0.618034 + Math.random() / count) % 1;
        const style = flake.style;
        style.left = ((i + Math.random()) / count * 100) + '%';
        style.width = ((mobile.matches ? 19 : 25) + depth * (mobile.matches ? 20 : 37)) + 'px';
        style.opacity = 0.16 + depth * 0.24;
        style.setProperty('--drift', (9 + Math.random() * (mobile.matches ? 12 : 32)) + 'px');
        style.animationDuration = duration + 's, ' + (3 + Math.random() * 4) + 's';
        style.animationDelay = -phase * duration + 's, ' + (-Math.random() * 8) + 's';
        layer.append(flake);
      }
    }
    reduced.addEventListener('change', populate);
    mobile.addEventListener('change', populate);
    populate();
  }

  async function init() {
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      prepareData(raw);
    } catch (err) {
      console.error('Failed to load im@s recap data:', err);
      document.getElementById('loadError').hidden = false;
      return;
    }

    initChibiSnow();
    bindEvents();
    renderHeroAndOverview();
    renderMembersSection();
    renderTimelineSection();
    renderMonthlyTableAndRenames();
    renderInteractionSection();
    renderKeywordsSection();
  }

  init();
})();
