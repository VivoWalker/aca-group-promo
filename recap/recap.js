(function () {
  'use strict';

  const DATA_URL = 'data/acahku-2026.json?v=20261223q';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const GROUP_KEYS = ['group1', 'group2'];
  const GROUP_LABELS = { group1: '微信一群', group2: '微信二群' };
  const AVATAR_PALETTE = ['#2D2AC2', '#E01A22', '#00B55B', '#16161B', '#B48300', '#4E46E5', '#C0392B', '#007A3D'];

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
          group1: '#7A88FF',
          group1Sel: '#5867F5',
          group2: '#1CD474',
          group2Sel: '#14A95B',
          peak: '#FF555C',
          yellow: '#FFD24A',
          heatColors: ['#1C1F2E', '#2A2F59', '#3E438F', '#5E64D9', '#8A94FF'],
          dayPartColors: ['#7A88FF', '#FFD24A', '#1CD474', '#FF555C'],
          donutColors: ['#7A88FF', '#FF555C', '#FFD24A'],
          cloudColors: ['#F4F1EA', '#FF6B70', '#8C97FF', '#3CE68D'],
          cloudHalo: '#0E0F16',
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
          group1: '#2D2AC2',
          group1Sel: '#1E1B8A',
          group2: '#00B55B',
          group2Sel: '#009349',
          peak: '#E01A22',
          yellow: '#FFD036',
          heatColors: ['#FAF8F4', '#EEF0FF', '#B8B9F8', '#6361E8', '#2D2AC2'],
          dayPartColors: ['#2D2AC2', '#FFD036', '#00B55B', '#E01A22'],
          donutColors: ['#2D2AC2', '#E01A22', '#FFD036'],
          cloudColors: ['#111114', '#E01A22', '#2D2AC2', '#008A44'],
          cloudHalo: '#FFFFFF',
          emptyCellStroke: '#DDD8CC',
          filledCellStroke: 'rgba(17,17,20,0.45)'
        };
  }

  const METRIC_META = {
    messages: { label: '发言', unit: '条' },
    stickers: { label: '表情包', unit: '次' },
    replies: { label: '引用', unit: '次' },
    night_messages: { label: '凌晨 0–6 时', unit: '条' }
  };

  const state = {
    data: null,
    activeGroup: 'group1',
    memberMetric: 'messages',
    timelineScope: 'combined',
    timelineView: 'monthly',
    timelineIdx: 0,
    interMode: 'all',
    selectedPairKey: null,
    pairSearch: '',
    mutualOnly: false,
    pairPage: 1,
    kwView: 'cloud',
    selectedWord: null,
    phrasePage: 1,
    personalView: 'list',
    personalMemberId: null,
    personalSearch: '',
    personalSort: 'messages',
    memberMaps: { group1: new Map(), group2: new Map() },
    timelinePoints: []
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

  function shortLabel(str, maxLen = 8) {
    const s = String(str ?? '');
    return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
  }

  const ROLE_TAG_RE = /^[「【\[（(]\s*群管\s*[」】\]）)]\s*/;

  function compactNodeName(name, maxLen = 8) {
    const stripped = String(name ?? '').replace(ROLE_TAG_RE, '').trim();
    return shortLabel(stripped || String(name ?? ''), maxLen);
  }

  function initialChar(name) {
    const stripped = String(name || '').replace(ROLE_TAG_RE, '').trim();
    const chars = Array.from(stripped || String(name || '?').trim());
    const clean = chars.find((ch) => !/^[\s「」【】\[\]()（）《》〈〉『』·._\-@#]$/.test(ch));
    const pick = clean || chars[0] || '?';
    return pick.toUpperCase();
  }

  function avatarPath(member) {
    const path = member?.avatar || '';
    return /^assets\/avatars\/group[12]\/u_[0-9a-f]{16}\.(jpg|png|webp|gif)$/.test(path) ? path : '';
  }

  function avatarContent(member) {
    const path = avatarPath(member);
    const label = escapeHtml(initialChar(member.name));
    return path ? label + `<img class="member-photo" src="${path}" alt="" loading="lazy" decoding="async">` : label;
  }

  document.addEventListener('error', (event) => {
    if (event.target.matches?.('.member-photo')) event.target.remove();
  }, true);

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

  function currentGroupData() {
    return state.data.groups[state.activeGroup];
  }

  function memberName(id, groupKey = state.activeGroup) {
    return state.memberMaps[groupKey]?.get(id)?.name || id;
  }

  function pairKeyOf(p) {
    return `${p.a}|${p.b}`;
  }

  function recapPeriod(meta) {
    return meta.start_date.slice(0, 7) + ' - ' + meta.end_date.slice(0, 7);
  }

  function parseIsoDate(dotDate) {
    const [y, m, d] = String(dotDate).split('.').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  function fmtDotDate(dateObj) {
    const y = dateObj.getUTCFullYear();
    const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getUTCDate()).padStart(2, '0');
    return `${y}.${m}.${d}`;
  }

  function getInitialGroupFromUrl() {
    const tab = new URLSearchParams(window.location.search).get('tab');
    return tab === 'group2' ? 'group2' : 'group1';
  }

  function updateUrlTab(groupKey) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', groupKey);
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    } catch (_) {
      // Ignore in restricted history contexts
    }
  }

  function computeOverlap119() {
    const g1Map = new Map(state.data.groups.group1.timeline.daily.map((d) => [d.date, d.count]));
    const g2Map = new Map(state.data.groups.group2.timeline.daily.map((d) => [d.date, d.count]));
    let days = 0;
    let g1 = 0;
    let g2 = 0;
    for (const [date, c1] of g1Map.entries()) {
      if (date >= '2026.08.26' && date <= '2026.12.22') {
        days += 1;
        g1 += c1;
        g2 += g2Map.get(date) || 0;
      }
    }
    const total = g1 + g2;
    return {
      days,
      g1,
      g2,
      total,
      g1Pct: total ? (g1 / total) * 100 : 0,
      g2Pct: total ? (g2 / total) * 100 : 0,
      g1Avg: days ? g1 / days : 0,
      g2Avg: days ? g2 / days : 0
    };
  }

  function getScopedTimeline(scope) {
    if (scope === 'combined') {
      return {
        monthly: state.data.combined.timeline.monthly,
        daily: state.data.combined.timeline.daily,
        weekday: state.data.combined.timeline.weekday,
        hourly: state.data.combined.timeline.hourly,
        day_parts: state.data.combined.timeline.day_parts,
        overview: state.data.combined.overview,
        isCombined: true,
        startDate: state.data.meta.start_date
      };
    }
    const g = state.data.groups[scope];
    if (scope === 'group2') {
      const firstIdx = Math.max(0, g.timeline.daily.findIndex((d) => d.date >= '2026.08.25'));
      const firstDate = g.timeline.daily[firstIdx]?.date || '2026.08.25';
      const firstYm = firstDate.slice(0, 7).replace('.', '-');
      const mIdx = Math.max(0, g.timeline.monthly.findIndex((m) => m.ym >= firstYm));
      return {
        monthly: g.timeline.monthly.slice(mIdx),
        daily: g.timeline.daily.slice(firstIdx),
        weekday: g.timeline.weekday,
        hourly: g.timeline.hourly,
        day_parts: g.timeline.day_parts,
        overview: g.overview,
        isCombined: false,
        startDate: firstDate
      };
    }
    return {
      monthly: g.timeline.monthly,
      daily: g.timeline.daily,
      weekday: g.timeline.weekday,
      hourly: g.timeline.hourly,
      day_parts: g.timeline.day_parts,
      overview: g.overview,
      isCombined: false,
      startDate: state.data.meta.start_date
    };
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

  function buildShareSvg(pct1, pct2) {
    const ct = getChartTheme();
    const w = 600;
    const h = 28;
    const w1 = Math.max(0, Math.min(w, (pct1 / 100) * w));
    const w2 = Math.max(0, w - w1);
    return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="一群占比 ${pct1.toFixed(1)}%，二群占比 ${pct2.toFixed(1)}%">
      <rect x="1" y="1" width="${Math.max(0, w1 - 1)}" height="${h - 2}" fill="${ct.group1}" stroke="${ct.border}" stroke-width="1.5"/>
      <rect x="${w1}" y="1" width="${Math.max(0, w2 - 1)}" height="${h - 2}" fill="${ct.group2}" stroke="${ct.border}" stroke-width="1.5"/>
      ${pct1 >= 14 ? `<text x="${w1 / 2}" y="18.5" text-anchor="middle" fill="${ct.isDark ? ct.darkInk : '#FFFFFF'}" font-size="12" font-weight="800">一群 ${pct1.toFixed(1)}%</text>` : ''}
      ${pct2 >= 14 ? `<text x="${w1 + w2 / 2}" y="18.5" text-anchor="middle" fill="${ct.darkInk}" font-size="12" font-weight="800">二群 ${pct2.toFixed(1)}%</text>` : ''}
    </svg>`;
  }

  // ===== Sync Active Group Across All Single-Group Modules =====
  function setActiveGroup(groupKey, { fromInit = false } = {}) {
    if (!GROUP_KEYS.includes(groupKey)) return;
    const changed = state.activeGroup !== groupKey;
    state.activeGroup = groupKey;
    state.selectedPairKey = null;
    state.pairSearch = '';
    state.pairPage = 1;
    state.selectedWord = null;
    state.phrasePage = 1;
    state.personalView = 'list';
    state.personalMemberId = null;

    const pairInput = document.getElementById('pairSearchInput');
    const pairClear = document.getElementById('pairSearchClear');
    if (pairInput) pairInput.value = '';
    if (pairClear) pairClear.hidden = true;

    document.querySelectorAll('[data-group-switch]').forEach((btn) => {
      const isAct = btn.dataset.groupSwitch === groupKey;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    });

    document.querySelectorAll('[data-active-group-label]').forEach((el) => {
      el.textContent = GROUP_LABELS[groupKey];
      el.classList.toggle('is-g2', groupKey === 'group2');
    });

    if (!fromInit && changed) {
      document.querySelectorAll('[data-group-sync]').forEach((card) => {
        card.classList.add('is-swapping');
        setTimeout(() => card.classList.remove('is-swapping'), 180);
      });
    }

    updateUrlTab(groupKey);
    renderMembersSection();
    renderInteractionSection();
    renderRepeatQuotes();
    renderKeywordsSection();

    const pDialog = document.getElementById('personalDialog');
    if (pDialog && pDialog.open) {
      renderPersonalDialog();
    }
  }

  // ===== Hero & 01 // Overview =====
  function renderHeroAndOverview() {
    const { meta, combined } = state.data;
    const charsPerEssay = 2000;
    const ov = combined.overview;
    const byG1 = ov.by_group.find((g) => g.key === 'group1');
    const byG2 = ov.by_group.find((g) => g.key === 'group2');

    document.getElementById('heroSubtitle').textContent =
      `${recapPeriod(meta)} · 微信一群 & 微信二群`;
    document.getElementById('heroBigMessages').textContent = fmt(ov.total_messages);
    document.getElementById('heroMiniSplit').innerHTML = `
      <div class="mini-split-item">
        <span class="mini-split-label">微信一群</span>
        <span class="mini-split-val">${fmt(byG1.messages)}</span>
        <span class="mini-split-pct">${byG1.pct.toFixed(2)}% · ${fmt(byG1.members)} 位群友</span>
      </div>
      <div class="mini-split-item is-g2">
        <span class="mini-split-label">微信二群</span>
        <span class="mini-split-val">${fmt(byG2.messages)}</span>
        <span class="mini-split-pct">${byG2.pct.toFixed(2)}% · ${fmt(byG2.members)} 位群友</span>
      </div>
    `;

    document.getElementById('overviewRangeNote').textContent = recapPeriod(meta);

    const kpis = [
      { cls: '', label: '双群总消息', val: fmt(ov.total_messages), sub: `日均 ${ov.daily_avg.toFixed(1)} 条` },
      { cls: 'is-red', label: '发言群友', val: fmt(ov.unique_active_members), sub: `一群 ${fmt(byG1.members)} · 二群 ${fmt(byG2.members)}` },
      { cls: 'is-green', label: '双群活跃天数', val: fmt(ov.active_days), sub: `覆盖 ${meta.total_days} 天` },
      { cls: 'is-yellow', label: '总发言字数', val: fmt(ov.total_chars), sub: `相当于写了约 ${fmt(Math.round(ov.total_chars / charsPerEssay))} 篇 Essay` }
    ];
    document.getElementById('overviewKpis').innerHTML = kpis.map((k) => `
      <div class="kpi-card ${k.cls}">
        <div class="kpi-label">${escapeHtml(k.label)}</div>
        <div class="kpi-value">${escapeHtml(k.val)}</div>
        <div class="kpi-sub">${escapeHtml(k.sub)}</div>
      </div>
    `).join('');

    const overlap = computeOverlap119();
    document.getElementById('groupShareContent').innerHTML = `
      <div class="share-block">
        <div class="share-header">
          <span class="share-title">全年消息占比</span>
          <span class="share-sub">总计 ${fmt(ov.total_messages)} 条</span>
        </div>
        <div class="share-svg-wrap">${buildShareSvg(byG1.pct, byG2.pct)}</div>
        <div class="share-legend">
          <span class="share-legend-item"><span class="dot dot-g1"></span>微信一群：${fmt(byG1.messages)} 条（${byG1.pct.toFixed(2)}%）</span>
          <span class="share-legend-item"><span class="dot dot-g2"></span>微信二群：${fmt(byG2.messages)} 条（${byG2.pct.toFixed(2)}%）</span>
        </div>
      </div>
      <div class="share-block">
        <div class="share-header">
          <span class="share-title">同期 ${overlap.days} 天对比</span>
        </div>
        <div class="share-svg-wrap">${buildShareSvg(overlap.g1Pct, overlap.g2Pct)}</div>
        <div class="share-legend">
          <span class="share-legend-item"><span class="dot dot-g1"></span>一群同期：${fmt(overlap.g1)} 条（日均 ${overlap.g1Avg.toFixed(1)}）</span>
          <span class="share-legend-item"><span class="dot dot-g2"></span>二群同期：${fmt(overlap.g2)} 条（日均 ${overlap.g2Avg.toFixed(1)}）</span>
        </div>
      </div>
    `;

    const peak = ov.peak_day;
    document.getElementById('peakDayContent').innerHTML = `
      <div class="peak-date-row">
        <span class="peak-date">${escapeHtml(peak.date.slice(0, 7))}</span>
        <span class="peak-weekday">${escapeHtml(peak.weekday)}</span>
      </div>
      <div class="peak-metrics">
        <div class="peak-stat"><strong>${fmt(peak.members)}</strong><span>位群友</span></div>
        <div class="peak-stat"><strong>${fmt(peak.messages)}</strong><span>条消息</span></div>
        <div class="peak-stat"><strong>${peak.ratio_to_avg.toFixed(1)}×</strong><span>相对日均</span></div>
      </div>
    `;

    // 06 // Memories
    document.getElementById('memoriesDesc').textContent = recapPeriod(meta);
    document.getElementById('memoriesStats').innerHTML = [
      [fmt(ov.total_messages), '条消息'],
      [fmt(ov.unique_active_members), '位群友发言'],
      [fmt(ov.active_days), '个活跃日'],
      [fmt(ov.total_chars), '字']
    ].map(([v, l]) => `<span class="mem-pill"><strong>${escapeHtml(v)}</strong>${escapeHtml(l)}</span>`).join('');
  }

  // ===== 02 // Members Leaderboard =====
  function renderMembersSection() {
    const g = currentGroupData();
    const metric = state.memberMetric;
    const ct = getChartTheme();
    const meta = METRIC_META[metric];
    const barColor = ct[state.activeGroup];

    document.querySelectorAll('#memberMetricTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.metric === metric;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    const sorted = [...g.members].sort((a, b) => (b[metric] || 0) - (a[metric] || 0)).slice(0, 10);
    const maxVal = sorted[0]?.[metric] || 1;
    const listEl = document.getElementById('memberRankList');

    listEl.innerHTML = sorted.map((m, idx) => {
      const rank = idx + 1;
      const val = m[metric] || 0;
      const pct = maxVal ? (val / maxVal) * 100 : 0;
      const subText = metric === 'messages'
        ? `占本群 ${m.share_pct.toFixed(2)}%`
        : metric === 'stickers'
          ? `${fmt(m.unique_stickers)} 种`
          : metric === 'replies'
            ? `活跃 ${fmt(m.active_days)} 天`
            : `占个人 ${m.messages ? ((val / m.messages) * 100).toFixed(1) : '0.0'}%`;
      return `
        <button type="button" class="rank-row ${rank <= 3 ? `is-top${rank}` : ''}" data-open-member="${escapeHtml(m.id)}">
          <span class="rank-num">#${rank}</span>
          <span class="avatar-chip" style="background:${avatarColor(m.id)}">${avatarContent(m)}</span>
          <span class="rank-main">
            <span class="rank-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
            ${buildInlineBarSvg(pct, rank === 1 ? ct.peak : barColor, 10, 1)}
          </span>
          <span class="rank-score">
            <strong>${fmt(val)}</strong>
            <span>${escapeHtml(meta.unit)} · ${escapeHtml(subText)}</span>
          </span>
        </button>
      `;
    }).join('');
  }

  // ===== 03 // Timeline (5 SVG Views + Group 2 Auto-Crop + 08.25 Marker) =====
  const mobileCharts = matchMedia('(max-width: 720px)');

  function renderTimelineSection() {
    const scope = state.timelineScope;
    const view = state.timelineView;
    const ct = getChartTheme();
    const tl = getScopedTimeline(scope);

    document.querySelectorAll('#timelineScopeSwitcher .skew-tab').forEach((btn) => {
      const act = btn.dataset.tlScope === scope;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-pressed', String(act));
    });

    const tag = document.getElementById('timelineScopeTag');
    tag.textContent = scope === 'combined' ? '双群合并' : GROUP_LABELS[scope];
    tag.className = `scope-tag ${scope === 'combined' ? 'scope-combined' : scope === 'group2' ? 'scope-single is-g2' : 'scope-single'}`;

    document.querySelectorAll('#timelineViewTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.tlView === view;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    document.getElementById('timelineJumpPeakBtn').hidden = !(view === 'daily' || view === 'heatmap');

    // Build selectable points for current view
    if (view === 'monthly') state.timelinePoints = tl.monthly;
    else if (view === 'daily' || view === 'heatmap') state.timelinePoints = tl.daily;
    else if (view === 'weekday') state.timelinePoints = tl.weekday;
    else state.timelinePoints = tl.hourly;

    if (state.timelineIdx < 0 || state.timelineIdx >= state.timelinePoints.length) {
      let defaultIdx = 0;
      if (state.timelinePoints.length > 0) {
        let bestVal = -1;
        state.timelinePoints.forEach((p, i) => {
          const v = p.total ?? p.count ?? 0;
          if (v > bestVal) {
            bestVal = v;
            defaultIdx = i;
          }
        });
      }
      state.timelineIdx = defaultIdx;
    }

    const stage = document.getElementById('timelineSvgStage');
    stage.classList.toggle('mobile-calendar', mobileCharts.matches && view === 'heatmap');
    stage.innerHTML = '';
    const legendEl = document.getElementById('timelineLegend');

    if (view === 'monthly') {
      renderMonthlySvg(stage, tl);
      legendEl.innerHTML = scope === 'combined'
        ? `<span class="legend-item"><span class="dot dot-g1"></span>微信一群</span>
           <span class="legend-item"><span class="dot dot-g2"></span>微信二群</span>
           <span class="legend-item"><span class="dot dot-peak"></span>选中 / 二群启用</span>`
        : `<span class="legend-item"><span class="heat-swatch" style="background:${ct[scope]}"></span>${GROUP_LABELS[scope]}</span>
           <span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>选中 / 最高月</span>`;
    } else if (view === 'daily') {
      renderDailyAreaSvg(stage, tl);
      legendEl.innerHTML = `<span class="legend-item"><span class="heat-swatch" style="background:${scope === 'group2' ? ct.group2 : ct.group1}"></span>每日消息数</span>
        ${scope === 'combined' ? '<span class="legend-item"><span class="dot dot-peak"></span>8 月二群启用</span>' : ''}`;
    } else if (view === 'weekday') {
      renderSimpleBarSvg(stage, tl.weekday, (d) => d.label, scope === 'group2' ? ct.group2 : ct.group1);
      legendEl.innerHTML = `<span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>选中 / 最高星期</span>`;
    } else if (view === 'hourly') {
      renderSimpleBarSvg(stage, tl.hourly, (d) => `${d.hour}h`, scope === 'group2' ? ct.group2 : ct.group1, true);
      legendEl.innerHTML = `<span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>选中 / 最高小时</span>`;
    } else {
      if (mobileCharts.matches) renderMobileCalendar(stage, tl);
      else renderHeatmapSvg(stage, tl);
      legendEl.innerHTML = `<span class="legend-item">少</span>
        ${ct.heatColors.map((c) => `<span class="heat-swatch" style="background:${c}"></span>`).join('')}
        <span class="legend-item">多</span>
        <span class="legend-item"><span class="heat-swatch" style="background:${ct.peak}"></span>最高日</span>`;
    }

    updateTimelineReadout(tl);
    renderDayParts(tl, scope);
  }

  function updateTimelineReadout(tl) {
    const view = state.timelineView;
    const p = state.timelinePoints[state.timelineIdx];
    const el = document.getElementById('timelineReadout');
    if (!p) {
      el.textContent = '暂无数据';
      return;
    }
    if (view === 'monthly') {
      const split = tl.isCombined ? `一群 ${fmt(p.group1)} 条 · 二群 ${fmt(p.group2)} 条` : `${GROUP_LABELS[state.timelineScope]}当月消息`;
      el.innerHTML = `<span class="readout-label">${escapeHtml(p.ym)}</span>
        <span class="readout-val">${fmt(p.total)} 条</span>
        <span class="readout-detail">${escapeHtml(split)}</span>`;
    } else if (view === 'daily' || view === 'heatmap') {
      let extra = `${fmt(p.members)} 位群友发言`;
      if (tl.isCombined) {
        const c1 = state.data.groups.group1.timeline.daily.find((d) => d.date === p.date)?.count || 0;
        const c2 = state.data.groups.group2.timeline.daily.find((d) => d.date === p.date)?.count || 0;
        extra += ` · 一群 ${fmt(c1)} / 二群 ${fmt(c2)}`;
      }
      el.innerHTML = `<span class="readout-label">${escapeHtml(p.date.slice(0, 7))}（${escapeHtml(p.weekday)}）</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">${escapeHtml(extra)}</span>`;
    } else if (view === 'weekday') {
      el.innerHTML = `<span class="readout-label">${escapeHtml(p.label)}</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">观察期内累计发言量</span>`;
    } else {
      const hh = String(p.hour).padStart(2, '0');
      const next = String((p.hour + 1) % 24).padStart(2, '0');
      el.innerHTML = `<span class="readout-label">${hh}:00 – ${next}:00</span>
        <span class="readout-val">${fmt(p.count)} 条</span>
        <span class="readout-detail">占该范围总消息 ${((p.count / (tl.overview.total_messages || 1)) * 100).toFixed(2)}%</span>`;
    }
  }

  function renderMonthlySvg(stage, tl) {
    const ct = getChartTheme();
    const items = tl.monthly;
    const W = 720;
    const H = 270;
    const pad = { l: 48, r: 18, t: 28, b: 36 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const maxV = Math.max(1, ...items.map((d) => d.total));
    const slotW = cw / items.length;
    const barW = Math.min(46, slotW * 0.64);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '月度消息柱状图' }, stage);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ch - (i / 4) * ch;
      svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: ct.grid, 'stroke-width': 1, 'stroke-dasharray': i === 0 ? '' : '3 3' }, svg);
      const t = svgEl('text', { x: pad.l - 6, y: y + 4, 'text-anchor': 'end', fill: ct.muted, 'font-size': 10.5, 'font-weight': 700 }, svg);
      t.textContent = fmt(Math.round((maxV * i) / 4));
    }

    items.forEach((d, idx) => {
      const cx = pad.l + idx * slotW + slotW / 2;
      const x = cx - barW / 2;
      const isSel = idx === state.timelineIdx;
      const g = svgEl('g', { class: 'svg-bar' }, svg);
      g.addEventListener('click', () => { state.timelineIdx = idx; renderTimelineSection(); });

      if (tl.isCombined) {
        const h1 = (d.group1 / maxV) * ch;
        const h2 = (d.group2 / maxV) * ch;
        if (d.group1 > 0) {
          svgEl('rect', {
            x, y: pad.t + ch - h1, width: barW, height: h1,
            fill: isSel ? ct.group1Sel : ct.group1,
            stroke: isSel ? ct.peak : ct.border, 'stroke-width': isSel ? 2.5 : 1.5
          }, g);
        }
        if (d.group2 > 0) {
          svgEl('rect', {
            x, y: pad.t + ch - h1 - h2, width: barW, height: h2,
            fill: isSel ? ct.group2Sel : ct.group2,
            stroke: isSel ? ct.peak : ct.border, 'stroke-width': isSel ? 2.5 : 1.5
          }, g);
        }
      } else {
        const h = (d.total / maxV) * ch;
        svgEl('rect', {
          x, y: pad.t + ch - h, width: barW, height: h,
          fill: isSel ? ct.peak : ct[state.timelineScope],
          stroke: ct.border, 'stroke-width': 1.5
        }, g);
      }

      if (isSel) {
        const totH = (d.total / maxV) * ch;
        const valT = svgEl('text', { x: cx, y: pad.t + ch - totH - 6, 'text-anchor': 'middle', fill: ct.peak, 'font-size': 11, 'font-weight': 900 }, g);
        valT.textContent = fmt(d.total);
      }

      // Click hit area covering whole column
      svgEl('rect', { x: pad.l + idx * slotW, y: pad.t, width: slotW, height: ch, fill: 'transparent' }, g);

      const lbl = svgEl('text', { x: cx, y: H - 14, 'text-anchor': 'middle', fill: isSel ? ct.peak : ct.ink, 'font-size': 11, 'font-weight': isSel ? 900 : 700 }, svg);
      lbl.textContent = d.ym.slice(5) + '月';
    });

    // 08.25 dashed marker in combined monthly view
    if (tl.isCombined) {
      const augIdx = items.findIndex((m) => m.ym === '2026-08');
      if (augIdx >= 0) {
        const mx = pad.l + augIdx * slotW + slotW * (25 / 31);
        svgEl('line', { x1: mx, y1: pad.t - 8, x2: mx, y2: pad.t + ch, stroke: ct.peak, 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, svg);
        svgEl('rect', { x: mx - 48, y: 4, width: 96, height: 18, rx: 2, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.2 }, svg);
        const mt = svgEl('text', { x: mx, y: 16.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': 10, 'font-weight': 900 }, svg);
        mt.textContent = '8 月二群启用';
      }
    }
  }

  function renderDailyAreaSvg(stage, tl) {
    const items = tl.daily;
    const W = 720;
    const H = 270;
    const pad = { l: 48, r: 18, t: 30, b: 36 };
    const cw = W - pad.l - pad.r;
    const ch = H - pad.t - pad.b;
    const maxV = Math.max(1, ...items.map((d) => d.count));
    const ct = getChartTheme();
    const accent = state.timelineScope === 'group2' ? ct.group2 : ct.group1;
    const xOf = (i) => pad.l + (items.length <= 1 ? cw / 2 : (i / (items.length - 1)) * cw);
    const yOf = (v) => pad.t + ch - (v / maxV) * ch;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '每日消息面积图' }, stage);

    for (let i = 0; i <= 4; i++) {
      const y = pad.t + ch - (i / 4) * ch;
      svgEl('line', { x1: pad.l, y1: y, x2: W - pad.r, y2: y, stroke: ct.grid, 'stroke-width': 1, 'stroke-dasharray': i === 0 ? '' : '3 3' }, svg);
      const t = svgEl('text', { x: pad.l - 6, y: y + 4, 'text-anchor': 'end', fill: ct.muted, 'font-size': 10.5, 'font-weight': 700 }, svg);
      t.textContent = fmt(Math.round((maxV * i) / 4));
    }

    const linePts = items.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.count).toFixed(1)}`).join(' ');
    const areaPts = `${xOf(0).toFixed(1)},${(pad.t + ch).toFixed(1)} ${linePts} ${xOf(items.length - 1).toFixed(1)},${(pad.t + ch).toFixed(1)}`;
    svgEl('polygon', { points: areaPts, fill: accent, 'fill-opacity': 0.22 }, svg);
    svgEl('polyline', { points: linePts, fill: 'none', stroke: accent, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, svg);

    // Month tick labels
    let lastYm = '';
    items.forEach((d, i) => {
      const ym = d.date.slice(0, 7);
      if (ym !== lastYm && (i === 0 || d.date.endsWith('.01'))) {
        lastYm = ym;
        const t = svgEl('text', { x: xOf(i), y: H - 14, 'text-anchor': i === 0 ? 'start' : 'middle', fill: ct.ink, 'font-size': 10.5, 'font-weight': 700 }, svg);
        t.textContent = ym.slice(5) + '月';
      }
    });

    // 08.25 marker in combined daily view
    if (tl.isCombined) {
      const mIdx = items.findIndex((d) => d.date === '2026.08.25');
      if (mIdx >= 0) {
        const mx = xOf(mIdx);
        svgEl('line', { x1: mx, y1: pad.t - 8, x2: mx, y2: pad.t + ch, stroke: ct.peak, 'stroke-width': 1.8, 'stroke-dasharray': '4 3' }, svg);
        svgEl('rect', { x: Math.min(W - 104, Math.max(pad.l, mx - 48)), y: 4, width: 96, height: 18, rx: 2, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.2 }, svg);
        const mt = svgEl('text', { x: Math.min(W - 56, Math.max(pad.l + 48, mx)), y: 16.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': 10, 'font-weight': 900 }, svg);
        mt.textContent = '8 月二群启用';
      }
    }

    // Active dot highlight
    const sel = items[state.timelineIdx];
    if (sel) {
      const sx = xOf(state.timelineIdx);
      const sy = yOf(sel.count);
      svgEl('line', { x1: sx, y1: pad.t, x2: sx, y2: pad.t + ch, stroke: ct.ink, 'stroke-width': 1, 'stroke-dasharray': '2 2', opacity: 0.6 }, svg);
      svgEl('circle', { cx: sx, cy: sy, r: 5.5, fill: ct.peak, stroke: ct.border, 'stroke-width': 1.8, class: 'svg-dot' }, svg);
    }

    // Interactive invisible scrub overlay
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
    const H = 260;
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

  function renderMobileCalendar(stage, tl) {
    const ct = getChartTheme();
    const peak = Math.max(1, ...tl.daily.map(d => d.count));
    const header = document.createElement('div');
    header.className = 'calendar-week';
    for (const label of ['月份', '周一', '周二', '周三', '周四', '周五', '周六', '周日']) {
      const span = document.createElement('span');
      span.textContent = label;
      header.append(span);
    }
    stage.append(header);
    let month, grid, selected;
    tl.daily.forEach((day, idx) => {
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
      cell.style.gridColumn = 2 + (parseIsoDate(day.date).getUTCDay() + 6) % 7;
      cell.style.backgroundColor = day.count === peak ? ct.peak : ct.heatColors[day.level];
      cell.style.color = day.count === peak || day.level >= 3 ? (ct.isDark ? ct.darkInk : '#fff') : ct.ink;
      cell.setAttribute('aria-label', day.date.slice(0, 7) + ' ' + day.weekday + ' ' + cell.textContent + '日' + '，' + fmt(day.count) + ' 条消息');
      cell.tabIndex = idx === state.timelineIdx ? 0 : -1;
      cell.setAttribute('aria-pressed', String(idx === state.timelineIdx));
      if (idx === state.timelineIdx) selected = cell;
      cell.addEventListener('click', () => {
        selected.tabIndex = -1;
        cell.tabIndex = 0;
        selected.setAttribute('aria-pressed', 'false');
        selected = cell;
        cell.setAttribute('aria-pressed', 'true');
        state.timelineIdx = idx;
        updateTimelineReadout(tl);
      });
      grid.append(cell);
    });
    // Center the selected date inside the calendar without moving the whole page.
    if (selected) stage.scrollTop = selected.offsetTop - stage.clientHeight / 2;
  }

  function renderHeatmapSvg(stage, tl) {
    const ct = getChartTheme();
    const items = tl.daily;
    if (!items.length) return;
    const peakCount = Math.max(1, ...items.map((d) => d.count));
    const firstDate = parseIsoDate(items[0].date);
    const startOffset = (firstDate.getUTCDay() + 6) % 7; // Monday = 0
    const totalCells = startOffset + items.length;
    const cols = Math.ceil(totalCells / 7);
    const cell = items.length > 200 ? 11.5 : 18;
    const gap = items.length > 200 ? 2.5 : 4;
    const step = cell + gap;
    const padL = 28;
    const padT = 22;
    const W = padL + cols * step + 10;
    const H = padT + 7 * step + 10;

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'svg-heatmap', role: 'img', 'aria-label': '日历热力图' }, stage);

    ['一', '', '三', '', '五', '', '日'].forEach((lbl, r) => {
      if (!lbl) return;
      const t = svgEl('text', { x: padL - 6, y: padT + r * step + cell * 0.78, 'text-anchor': 'end', fill: ct.muted, 'font-size': items.length > 200 ? 9.5 : 11, 'font-weight': 700 }, svg);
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
        const mt = svgEl('text', { x, y: padT - 7, fill: ct.ink, 'font-size': items.length > 200 ? 9.5 : 11, 'font-weight': 800 }, svg);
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
      title.textContent = `${d.date.slice(0, 7)} (${d.weekday}): ${fmt(d.count)} 条 / ${fmt(d.members)} 位群友`;
      rect.addEventListener('click', () => { state.timelineIdx = idx; renderTimelineSection(); });
    });
  }

  function renderDayParts(tl, scope) {
    const ct = getChartTheme();
    const peakH = tl.hourly.reduce((best, cur) => (cur.count > best.count ? cur : best), tl.hourly[0]);
    const hh = String(peakH.hour).padStart(2, '0');
    const nh = String((peakH.hour + 1) % 24).padStart(2, '0');
    const partsHtml = tl.day_parts.map((p, idx) => `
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
        <span>最活跃小时（${escapeHtml(scope === 'combined' ? '双群合并' : GROUP_LABELS[scope])}）</span>
        <strong>${hh}:00 – ${nh}:00 · ${fmt(peakH.count)} 条</strong>
        <span>日均 <b>${tl.overview.daily_avg.toFixed(1)}</b> 条</span>
      </div>
    `;
  }

  // ===== 04 // Interactions & Emoji =====
  function getFilteredPairs() {
    const g = currentGroupData();
    const rawPairs = g.interactions.pairs[state.interMode] || [];
    const tokens = state.pairSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return rawPairs.filter((p) => {
      if (state.mutualOnly && !p.mutual) return false;
      if (tokens.length === 0) return true;
      const nA = memberName(p.a).toLowerCase();
      const nB = memberName(p.b).toLowerCase();
      if (tokens.length === 1) {
        return nA.includes(tokens[0]) || nB.includes(tokens[0]);
      }
      return (nA.includes(tokens[0]) && nB.includes(tokens[1])) ||
             (nA.includes(tokens[1]) && nB.includes(tokens[0]));
    });
  }

  function renderInteractionSection() {
    const g = currentGroupData();
    document.querySelectorAll('#interactionModeTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.interMode === state.interMode;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    const filtered = getFilteredPairs();
    document.getElementById('pairMatchCount').textContent = `${fmt(filtered.length)} 组`;

    const allModePairs = g.interactions.pairs[state.interMode] || [];
    let focalPair = filtered.find((p) => pairKeyOf(p) === state.selectedPairKey) ||
                    allModePairs.find((p) => pairKeyOf(p) === state.selectedPairKey) ||
                    filtered[0] || allModePairs[0] || null;
    if (focalPair) state.selectedPairKey = pairKeyOf(focalPair);

    // Ranking pagination (5 per page)
    const perPage = 5;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (state.pairPage > totalPages) state.pairPage = totalPages;
    const pageItems = filtered.slice((state.pairPage - 1) * perPage, state.pairPage * perPage);

    const listEl = document.getElementById('pairRankList');
    if (pageItems.length === 0) {
      listEl.innerHTML = '<div class="empty-inline">没有符合筛选条件的互动搭档</div>';
    } else {
      listEl.innerHTML = pageItems.map((p) => {
        const na = memberName(p.a);
        const nb = memberName(p.b);
        const isSel = focalPair && pairKeyOf(p) === pairKeyOf(focalPair);
        return `
          <button type="button" class="pair-row ${isSel ? 'is-selected' : ''}" data-pair-key="${escapeHtml(pairKeyOf(p))}">
            <div class="pair-names">
              <div class="pair-title">
                <span>${escapeHtml(shortLabel(na, 10))}</span>
                <span style="color:var(--coral)">⇄</span>
                <span>${escapeHtml(shortLabel(nb, 10))}</span>
              </div>
              <div class="pair-dir">${escapeHtml(shortLabel(na, 8))}→${p.a_to_b} · ${escapeHtml(shortLabel(nb, 8))}→${p.b_to_a}</div>
            </div>
            <div class="pair-right">
              <span class="pair-total">${fmt(p.total)}</span>
              ${p.mutual ? '<span class="mutual-badge">有来有往</span>' : ''}
            </div>
          </button>
        `;
      }).join('');
    }

    document.getElementById('pairPageInfo').textContent = `${state.pairPage} / ${totalPages}`;
    document.getElementById('pairPrevBtn').disabled = state.pairPage <= 1;
    document.getElementById('pairNextBtn').disabled = state.pairPage >= totalPages;

    renderNetworkGraphSvg(allModePairs, focalPair);
    renderRecordsAndEmoji(g);
  }

  function renderNetworkGraphSvg(modePairs, focalPair) {
    const ct = getChartTheme();
    const stage = document.getElementById('networkSvgStage');
    const summaryEl = document.getElementById('networkPairSummary');
    stage.innerHTML = '';

    if (!focalPair) {
      stage.innerHTML = '<div class="empty-inline">暂无可展示的互动关系</div>';
      summaryEl.textContent = '无选中搭档';
      return;
    }

    const p1 = focalPair.a;
    const p2 = focalPair.b;
    const neighborWeight = new Map();
    modePairs.forEach((edge) => {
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
    neighbors.forEach((id, i) => {
      pos.set(id, { ...ringCoords[i], main: false });
    });

    const edges = modePairs.filter((e) => nodeIds.has(e.a) && nodeIds.has(e.b)).slice(0, 18);
    const maxEdge = Math.max(1, ...edges.map((e) => e.total));
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '群友互动关系网络图' }, stage);

    // Draw edges first
    edges.forEach((e) => {
      const a = pos.get(e.a);
      const b = pos.get(e.b);
      const isFocal = pairKeyOf(e) === pairKeyOf(focalPair);
      const sw = 1.6 + (e.total / maxEdge) * 6.5;

      const line = svgEl('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: isFocal ? ct.peak : ct.edgeMuted,
        'stroke-width': isFocal ? Math.max(4, sw) : sw,
        'stroke-opacity': isFocal ? 0.95 : 0.6,
        'stroke-linecap': 'round'
      }, svg);
      if (isFocal) line.setAttribute('stroke-dasharray', '');

      const hit = svgEl('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: 'transparent', 'stroke-width': mobile ? 23 : 15, class: 'net-edge-hit'
      }, svg);
      const title = svgEl('title', {}, hit);
      title.textContent = `${memberName(e.a)} ⇄ ${memberName(e.b)}: ${e.total} 次（点击切换搭档）`;
      hit.addEventListener('click', () => {
        state.selectedPairKey = pairKeyOf(e);
        renderInteractionSection();
      });
    });

    // Edge weight badge for focal pair
    svgEl('rect', { x: W / 2 - (mobile ? 30 : 26), y: mobile ? 151 : 152, width: mobile ? 60 : 52, height: mobile ? 26 : 24, rx: 3, fill: ct.yellow, stroke: ct.darkInk, 'stroke-width': 1.8 }, svg);
    const midText = svgEl('text', { x: W / 2, y: mobile ? 169 : 168.5, 'text-anchor': 'middle', fill: ct.darkInk, 'font-size': mobile ? 15 : 12.5, 'font-weight': 900 }, svg);
    midText.textContent = `${focalPair.total}次`;

    // Draw nodes
    [...nodeIds].forEach((id) => {
      const p = pos.get(id);
      const r = mobile ? (p.main ? 37 : 27) : (p.main ? 28 : 20);
      const name = memberName(id);
      const shortName = compactNodeName(name, 8);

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
      initT.textContent = initialChar(name);
      const photo = avatarPath(state.memberMaps[state.activeGroup]?.get(id));
      if (photo) {
        const size = (r - 1.6) * 2;
        svgEl('image', {
          href: photo, width: size, height: size,
          x: p.x - size / 2, y: p.y - size / 2,
          preserveAspectRatio: 'xMidYMid slice',
          style: 'clip-path:circle(50%) fill-box', class: 'member-photo'
        }, avatarG);
      }
      const aTitle = svgEl('title', {}, avatarG);
      aTitle.textContent = `点击筛选「${name}」`;
      avatarG.addEventListener('click', () => {
        state.pairSearch = name;
        state.pairPage = 1;
        const input = document.getElementById('pairSearchInput');
        const clear = document.getElementById('pairSearchClear');
        if (input) input.value = name;
        if (clear) clear.hidden = false;
        renderInteractionSection();
      });

      // Clickable nickname pill -> open Personal Recap
      const estW = Array.from(shortName).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 127 ? 11.5 : 6.8), 16);
      const pillW = mobile ? (p.main ? 140 : 98) : Math.min(128, Math.max(54, Math.ceil(estW)));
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
        'font-size': mobile ? 14 : 10.5, 'font-weight': 800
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
      lTitle.textContent = `打开「${name}」的个人年报`;
      labelG.addEventListener('click', () => openPersonalDialog(id));
    });

    summaryEl.innerHTML = `
      <span>
        <strong>${escapeHtml(memberName(focalPair.a))}</strong> → ${focalPair.a_to_b} 次 ·
        <strong>${escapeHtml(memberName(focalPair.b))}</strong> → ${focalPair.b_to_a} 次
      </span>
      <span style="display:inline-flex;align-items:center;gap:8px">
        <span>合计 <strong style="color:var(--coral)">${fmt(focalPair.total)}</strong> 次</span>
        ${focalPair.mutual ? '<span class="mutual-badge">有来有往</span>' : ''}
      </span>
    `;
  }

  function renderRepeatQuotes() {
    const quotes = currentGroupData().interactions.repeat_quotes || [];
    document.getElementById('repeatQuotes').hidden = !quotes.length;
    document.getElementById('repeatQuoteList').innerHTML = quotes.map(q => `
      <li value="${q.rank}">
        <span class="rank-num">#${q.rank}</span>
        <p class="repeat-text">${escapeHtml(q.text)}</p>
        <span class="repeat-count">跟读 <strong>${fmt(q.follows)}</strong> 次 · ${fmt(q.chains)} 段</span>
      </li>`).join('');
  }

  function renderRecordsAndEmoji(g) {
    const rec = g.interactions.records;
    document.getElementById('groupRecordsGrid').innerHTML = [
      ['引用回复', fmt(rec.replies)],
      ['@ 群友次数', fmt(rec.mentions)],
      ['复读段数', fmt(rec.repeat_chains)],
      ['普通图片', fmt(rec.plain_images)]
    ].map(([l, v]) => `
      <div class="record-tile">
        <div class="record-tile-label">${escapeHtml(l)}</div>
        <div class="record-tile-val">${escapeHtml(v)}</div>
      </div>
    `).join('');

    const ct = getChartTheme();
    const em = g.interactions.emojis;
    const total = Math.max(1, em.total);
    const segments = [
      { label: '自定义表情包', value: em.breakdown.stickers || 0, color: ct.donutColors[0] },
      { label: 'Emoji', value: em.breakdown.unicode || 0, color: ct.donutColors[1] },
      { label: '微信自带表情', value: em.breakdown.wechat_faces || 0, color: ct.donutColors[2] }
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

    document.getElementById('emojiBreakdownContent').innerHTML = `
      <svg class="emoji-donut-svg" viewBox="0 0 180 180" role="img" aria-label="微信表情构成环形图">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="${ct.track}" stroke-width="28"/>
        ${circlesHtml}
        <circle cx="90" cy="90" r="78" fill="none" stroke="${ct.border}" stroke-width="2"/>
        <circle cx="90" cy="90" r="50" fill="${ct.cardBg}" stroke="${ct.border}" stroke-width="2"/>
        <text x="90" y="88" text-anchor="middle" fill="${ct.ink}" font-size="22" font-weight="900" font-style="italic">${fmt(em.total)}</text>
        <text x="90" y="106" text-anchor="middle" fill="${ct.muted}" font-size="11" font-weight="700">表情总次数</text>
      </svg>
      <div>
        <div class="emoji-legend-list">
          ${segments.map((s) => `
            <div class="emoji-legend-item">
              <span class="emoji-legend-name"><span class="heat-swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>
              <span class="emoji-legend-val">${fmt(s.value)} <small style="font-size:11px;color:var(--ink-muted)">(${((s.value / total) * 100).toFixed(1)}%)</small></span>
            </div>
          `).join('')}
        </div>
        <div class="emoji-kind-badge">表情包种类：<strong>${fmt(em.unique_stickers)}</strong> 种</div>
      </div>
    `;

    // Top 10 Stickers Wall
    const topStickers = em.top_stickers || [];
    const maxS = topStickers[0]?.count || 1;
    const gridEl = document.getElementById('topStickersGrid');
    if (gridEl) {
      if (!topStickers.length) {
        gridEl.innerHTML = '<div class="empty-inline" style="grid-column:1/-1">暂无可用的热门表情包文件</div>';
      } else {
        const barColor = ct[state.activeGroup];
        gridEl.innerHTML = topStickers.map((st, idx) => {
          const pct = (st.count / maxS) * 100;
          const rankCls = st.rank <= 3 ? `is-r${st.rank}` : '';
          return `
            <button type="button" class="sticker-card" data-sticker-idx="${idx}" aria-label="预览第 ${st.rank} 名热门表情包，共发送 ${st.count} 次">
              <div class="sticker-stage">
                <span class="sticker-rank ${rankCls}">#${st.rank}</span>
                ${st.animated ? '<span class="sticker-anim-tag">动图</span>' : ''}
                <img src="${escapeHtml(st.src)}" alt="${escapeHtml(GROUP_LABELS[state.activeGroup])}热门表情包 #${st.rank}" loading="lazy">
              </div>
              <div class="sticker-meta">
                <div class="sticker-meta-row">
                  <strong>${fmt(st.count)} 次</strong>
                  <span>${fmt(st.users)} 位群友</span>
                </div>
                ${buildInlineBarSvg(pct, st.rank === 1 ? ct.peak : barColor, 8, 1)}
              </div>
            </button>
          `;
        }).join('');
      }
    }
  }

  function openStickerPreview(idx) {
    const g = currentGroupData();
    const list = g.interactions.emojis.top_stickers || [];
    const st = list[idx];
    if (!st) return;
    document.getElementById('stickerDialogKicker').textContent = `${GROUP_LABELS[state.activeGroup]} · TOP #${st.rank}`;
    document.getElementById('stickerDialogTitle').textContent = `热门表情包 #${st.rank}${st.animated ? '（动图）' : ''}`;
    document.getElementById('stickerDialogBody').innerHTML = `
      <div class="sticker-preview-box">
        <img src="${escapeHtml(st.src)}" alt="${escapeHtml(GROUP_LABELS[state.activeGroup])}热门表情包 #${st.rank}">
      </div>
      <div class="sticker-preview-stats">
        <div class="p9-cell"><span>发送次数</span><strong>${fmt(st.count)}</strong></div>
        <div class="p9-cell"><span>使用人数</span><strong>${fmt(st.users)}</strong></div>
      </div>
    `;
    const format = st.animated ? 'gif' : 'png';
    const download = document.createElement('a');
    download.className = 'skew-btn skew-btn-yellow sticker-download';
    download.href = st.src.replace(/\.webp$/, '.' + format);
    download.download = `ACAHKU-${GROUP_LABELS[state.activeGroup]}-表情包${st.rank}.${format}`;
    const caption = document.createElement('span');
    caption.className = 'unskew';
    caption.textContent = st.animated ? '下载动图 GIF ↓' : '下载图片 PNG ↓';
    download.append(caption);
    document.getElementById('stickerDialogBody').append(download);
    const dlg = document.getElementById('stickerPreviewDialog');
    if (dlg && !dlg.open) dlg.showModal();
    window.dispatchEvent(new CustomEvent('acahku:dialogtoggle'));
  }

  // ===== 05 // Keywords =====
  function updateCloudSelection() {
    const svg = document.querySelector('#keywordsViewContent .word-cloud-svg');
    const readout = document.getElementById('kwSelectedReadout');
    if (svg) {
      svg.querySelectorAll('.wc-item').forEach((g) => {
        const w = g.dataset.kwWord;
        const isSel = Boolean(state.selectedWord && state.selectedWord.word === w);
        g.classList.toggle('is-selected', isSel);
        const bg = g.querySelector('.wc-sel-bg');
        if (bg) bg.style.display = isSel ? '' : 'none';
        if (isSel) g.parentNode.appendChild(g);
      });
    }
    if (readout && state.kwView === 'cloud') {
      readout.hidden = false;
      if (state.selectedWord) {
        const sw = state.selectedWord;
        const usersTxt = sw.users ? ` · ${fmt(sw.users)} 位群友` : '';
        readout.innerHTML = `<span>已选中「<strong>${escapeHtml(sw.word)}</strong>」 · 第 #${sw.rank} 名</span>
          <span style="white-space:nowrap"><strong style="color:var(--coral)">${fmt(sw.count)}</strong> 条消息${escapeHtml(usersTxt)}</span>`;
      } else {
        readout.innerHTML = '<span>点击词云中任意词查看统计</span><span style="color:var(--ink-muted)">本群热词 Top 50</span>';
      }
    }
  }

  function renderWordCloudSvg(stage, words) {
    const ct = getChartTheme();
    const W = 760;
    const H = 450;
    const padX = 14;
    const padY = 14;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'word-cloud-svg', role: 'img', 'aria-label': '本群热梗词云图' }, stage);
    const layer = svgEl('g', {}, svg);
    const measurer = svgEl('text', {
      x: -9999, y: -9999, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'font-family': "var(--font-sans)"
    }, svg);

    const maxC = words[0]?.count || 1;
    const minC = words[words.length - 1]?.count || 1;
    const placed = [];

    function overlaps(box) {
      if (box.x1 < padX || box.x2 > W - padX || box.y1 < padY || box.y2 > H - padY) return true;
      for (let i = 0; i < placed.length; i++) {
        const b = placed[i];
        if (box.x1 < b.x2 && box.x2 > b.x1 && box.y1 < b.y2 && box.y2 > b.y1) return true;
      }
      return false;
    }

    words.forEach((w, idx) => {
      const ratio = maxC === minC ? 1 : (w.count - minC) / (maxC - minC);
      const baseFs = Math.round(13 + Math.pow(ratio, 0.54) * 39);
      const fw = idx < 10 ? 900 : (idx < 30 ? 800 : 700);
      const allowVert = idx >= 6 && w.word.length <= 4 && ((idx * 7 + w.word.charCodeAt(0)) % 4 === 0);
      const padBox = idx < 6 ? 5 : 3;

      let chosen = null;
      const attempts = [];
      if (allowVert) attempts.push({ fs: baseFs, rot: -90 });
      attempts.push({ fs: baseFs, rot: 0 });
      attempts.push({ fs: Math.max(11, Math.round(baseFs * 0.82)), rot: 0 });

      for (const att of attempts) {
        measurer.setAttribute('font-size', String(att.fs));
        measurer.setAttribute('font-weight', String(fw));
        measurer.textContent = w.word;
        let bw = 0;
        let bh = 0;
        try {
          const bb = measurer.getBBox();
          bw = bb.width;
          bh = bb.height;
        } catch (_) {}
        if (bw <= 0 || bh <= 0) {
          bw = Array.from(w.word).reduce((sum, ch) => sum + (ch.charCodeAt(0) > 127 ? att.fs * 1.02 : att.fs * 0.62), 0);
          bh = att.fs * 1.15;
        }
        const boxW = att.rot === -90 ? bh : bw;
        const boxH = att.rot === -90 ? bw : bh;
        const seedAngle = ((idx * 2.39996) % (Math.PI * 2));

        for (let step = 0; step <= 1800; step++) {
          const angle = seedAngle + step * 0.27;
          const r = 2.4 * step * 0.145;
          const cx = W / 2 + r * 1.65 * Math.cos(angle);
          const cy = H / 2 + r * 0.94 * Math.sin(angle);
          const cand = {
            x1: cx - boxW / 2 - padBox,
            x2: cx + boxW / 2 + padBox,
            y1: cy - boxH / 2 - padBox,
            y2: cy + boxH / 2 + padBox
          };
          if (!overlaps(cand)) {
            chosen = { cx, cy, fs: att.fs, rot: att.rot, bw, bh, box: cand };
            break;
          }
        }
        if (chosen) break;
      }

      if (!chosen) return;
      placed.push(chosen.box);

      const g = svgEl('g', {
        class: 'wc-item',
        transform: `translate(${chosen.cx.toFixed(1)}, ${chosen.cy.toFixed(1)}) rotate(${chosen.rot})`,
        'data-kw-word': w.word,
        'data-kw-count': w.count,
        'data-kw-users': w.users || 0,
        'data-kw-rank': idx + 1,
        role: 'button',
        tabindex: '0',
        'aria-label': `${w.word}，${w.count} 条消息`
      }, layer);

      svgEl('rect', {
        class: 'wc-sel-bg',
        x: (-chosen.bw / 2 - 5).toFixed(1),
        y: (-chosen.bh / 2 - 2).toFixed(1),
        width: (chosen.bw + 10).toFixed(1),
        height: (chosen.bh + 4).toFixed(1),
        rx: 2,
        fill: ct.yellow,
        stroke: ct.darkInk,
        'stroke-width': 1.8,
        style: 'display:none'
      }, g);

      const tAttrs = {
        x: 0, y: 0,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': chosen.fs,
        'font-weight': fw,
        fill: ct.cloudColors[idx % 4]
      };
      if (idx < 5) {
        tAttrs['paint-order'] = 'stroke fill';
        tAttrs.stroke = ct.cloudHalo;
        tAttrs['stroke-width'] = '4';
        tAttrs['stroke-linejoin'] = 'round';
      }
      const t = svgEl('text', tAttrs, g);
      t.textContent = w.word;
      const tip = svgEl('title', {}, g);
      tip.textContent = `${w.word}：${fmt(w.count)} 条 / ${fmt(w.users || 0)} 位群友`;
    });

    measurer.remove();
  }

  function renderKeywordsSection() {
    const g = currentGroupData();
    const view = state.kwView;

    document.querySelectorAll('#keywordViewTabs .skew-tab').forEach((btn) => {
      const act = btn.dataset.kwView === view;
      btn.classList.toggle('active', act);
      btn.setAttribute('aria-selected', String(act));
    });

    const content = document.getElementById('keywordsViewContent');
    const readout = document.getElementById('kwSelectedReadout');
    const phrasePag = document.getElementById('phrasePagination');

    if (view === 'cloud') {
      phrasePag.hidden = true;
      const words = g.keywords.top_words;
      content.innerHTML = `<div class="word-cloud-stage" id="wordCloudStage"></div>`;
      renderWordCloudSvg(document.getElementById('wordCloudStage'), words);
      updateCloudSelection();
    } else if (view === 'list') {
      readout.hidden = true;
      phrasePag.hidden = true;
      const words = g.keywords.top_words;
      content.innerHTML = `<div class="word-list-grid">${words.map((w, idx) => {
        return `<div class="word-list-row" title="${escapeHtml(`${w.users || 0} 位群友`)}">
          <span class="word-rank">#${idx + 1}</span>
          <span class="word-text">${escapeHtml(w.word)}</span>
          <span class="word-count">${fmt(w.count)}</span>
        </div>`;
      }).join('')}</div>`;
    } else {
      readout.hidden = true;
      phrasePag.hidden = false;
      const phrases = g.keywords.catchphrases || [];
      const perPage = 10;
      const totalPages = Math.max(1, Math.ceil(phrases.length / perPage));
      if (state.phrasePage > totalPages) state.phrasePage = totalPages;
      const slice = phrases.slice((state.phrasePage - 1) * perPage, state.phrasePage * perPage);
      content.innerHTML = `<div class="phrase-list">${slice.map((p) => `
        <div class="phrase-row">
          <span class="phrase-text">${escapeHtml(p.phrase)}</span>
          <span class="phrase-meta"><strong>${fmt(p.count)}</strong> 次 · ${fmt(p.users)} 位群友</span>
        </div>
      `).join('')}</div>`;
      document.getElementById('phrasePageInfo').textContent = `${state.phrasePage} / ${totalPages}`;
      document.getElementById('phrasePrevBtn').disabled = state.phrasePage <= 1;
      document.getElementById('phraseNextBtn').disabled = state.phrasePage >= totalPages;
    }

  }

  // ===== Dialog A: Personal Recap =====
  function openPersonalDialog(memberId = null, sortMetric = null) {
    if (sortMetric && METRIC_META[sortMetric]) {
      state.personalSort = sortMetric;
    }
    if (memberId && state.memberMaps[state.activeGroup].has(memberId)) {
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
    window.dispatchEvent(new CustomEvent('acahku:dialogtoggle'));
  }

  const DRAW_FORM_URL = 'https://forms.gle/KxVTq69R1TY6VR8z5';

  // Public draw reference only. The site validator checks suffixes across both groups.
  function drawCode(member) {
    return 'ACA29-' + member.id.slice(-6).toUpperCase();
  }

  async function copyDrawCode(ticket) {
    const code = ticket.querySelector('.draw-code');
    const button = ticket.querySelector('button');
    const status = ticket.querySelector('[role="status"]');
    status.textContent = '';
    button.disabled = true;
    let copied = false;
    try {
      await navigator.clipboard.writeText(code.textContent);
      copied = true;
    } catch {
      // Embedded browsers may only support copying a selection inside the dialog.
      if (!ticket.isConnected || !ticket.closest('dialog[open]')) return;
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      try { copied = document.execCommand('copy'); } catch {}
      if (copied) selection.removeAllRanges();
    } finally {
      button.disabled = false;
    }
    status.textContent = copied ? '✓ 编号已复制，点「填写抽奖问卷」即可提交！' : '请长按或选中编号，手动复制';
  }

  async function savePersonalPng(button, m, group) {
    const label = button.querySelector('span');
    button.disabled = true;
    label.textContent = '正在生成…';
    try {
      const photo = new Image();
      const path = avatarPath(m);
      if (path) photo.src = path;
      const loadLogo = async src => {
        const logo = new Image();
        logo.src = src;
        await logo.decode();
        return logo;
      };
      const [loaded, society, kirameki] = await Promise.all([
        path && photo.decode().then(() => true, () => false),
        loadLogo('../assets/thumbs/soc-logo.webp'),
        loadLogo('../assets/thumbs/jong-logo.webp')
      ]);
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1600;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      const ct = getChartTheme();
      const blue = ct.isDark ? '#3D3AC4' : '#2D2AC2';
      const textBlue = ct.group1;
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
        ctx.font = weight + ' ' + size + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
        ctx.fillStyle = color;
        const chars = Array.from(String(value));
        let end = chars.length;
        while (end && ctx.measureText(chars.slice(0, end).join('')).width > width - 2) end--;
        const line = chars.slice(0, end).join('') + (end < chars.length ? '…' : '');
        ctx.fillText(line, x, y, width);
      };
      function panel(y, height, color = panelBg) {
        rect(28, y + 4, 492, height, shadowInk);
        rect(24, y, 492, height, borderInk);
        rect(26, y + 2, 488, height - 4, color);
      }
      rect(0, 0, 540, 800, paper);
      for (let y = 4; y < 800; y += 10) {
        for (let x = 4; x < 540; x += 10) rect(x, y, 1, 1, dotColor);
      }
      rect(0, 0, 540, 65, headerBg);
      // Keep both original emblems on white, as in the homepage lockup.
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(150, 0);
      ctx.lineTo(136, 65);
      ctx.lineTo(0, 65);
      ctx.closePath();
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.drawImage(society, 10, 8, 48, 50);
      text('×', 60, 39, 17, darkInk);
      ctx.drawImage(kirameki, 77, 5, 55, 55);
      text('ACAHKU  /  2026', 161, 40, 20, yellow, 175);
      text('个人年报  //  ' + GROUP_LABELS[group], 350, 39, 16, '#fff', 178);
      panel(85, 118, yellow);
      rect(42, 103, 82, 82, darkInk);
      if (loaded) ctx.drawImage(photo, 45, 106, 76, 76);
      else text(initialChar(m.name), 63, 157, 36, '#fff', 45);
      text(m.name, 143, 122, 27, darkInk, 350);
      text(`发言第 ${m.rank} 名   /   占本群 ${m.share_pct.toFixed(2)}%`, 144, 152, 16, darkInk);
      rect(144, 162, 344, 29, darkInk);
      text('年报抽奖(1/17截止)  /  ' + drawCode(m), 153, 182, 15, yellow, 326);
      panel(222, 198);
      const metrics = [
        ['发言条数', m.messages], ['发言天数', m.active_days], ['最长连续天数', m.longest_streak],
        ['表情包次数', m.stickers], ['表情包种类', m.unique_stickers], ['普通图片', m.plain_images],
        ['引用回复', m.replies], ['@ 群友次数', m.mentions], ['凌晨发言', m.night_messages]
      ];
      for (const i of [1, 2]) {
        rect(24 + i * 164, 222, 1, 198, ct.isDark ? borderInk : ink);
        rect(24, 222 + i * 66, 492, 1, ct.isDark ? borderInk : ink);
      }
      metrics.forEach(([title, value], i) => {
        const x = 40 + i % 3 * 164, y = 244 + Math.floor(i / 3) * 66;
        text(title, x, y, 13);
        text(fmt(value), x, y + 31, 25, i ? textBlue : peakColor, 134);
      });
      panel(439, 158);
      const peak = Math.max(1, ...m.hourly);
      text('24 小时发言分布', 42, 470, 18);
      text('最活跃  ' + m.hourly.indexOf(peak) + ' 时', 362, 470, 15, peakColor);
      m.hourly.forEach((count, hour) => {
        const height = count / peak * 71, x = 43 + 19 * hour;
        rect(x, 558 - height, 14, height, count === peak ? peakColor : textBlue);
        if (hour % 4 === 0 || hour === 23) text(String(hour).padStart(2, '0'), x, 578, 11);
      });
      rect(42, 558, 454, 2, borderInk);
      panel(616, 121, blue);
      text(`发起复读  ${fmt(m.repeat_initiated)} 次     跟读  ${fmt(m.repeat_followed)} 次`, 42, 649, 18, '#fff');
      text('常互动搭档', 42, 684, 14, yellow);
      const peers = m.top_partners.filter(pt => state.memberMaps[group].has(pt.id)).slice(0, 3);
      peers.forEach((pt, i) => text(memberName(pt.id, group), 42 + 154 * i, 713, 15, '#fff', 144));
      if (!peers.length) text('暂无互动记录', 42, 713, 15, '#fff');
      const meta = state.data.meta;
      text(recapPeriod(meta), 25, 778, 14, ink);
      text('ACA  /  WECHAT RECAP', 343, 778, 13, ink, 176);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG encoding failed');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `ACAHKU-2026-${GROUP_LABELS[group]}-第${m.rank}名.png`;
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
    const g = currentGroupData();
    const listView = document.getElementById('personalListView');
    const detailView = document.getElementById('personalDetailView');

    document.querySelectorAll('#personalSortTabs .skew-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.sortMetric === state.personalSort);
    });

    if (state.personalView === 'detail' && state.personalMemberId && state.memberMaps[state.activeGroup].has(state.personalMemberId)) {
      listView.hidden = true;
      detailView.hidden = false;
      const ct = getChartTheme();
      const m = state.memberMaps[state.activeGroup].get(state.personalMemberId);
      const maxH = Math.max(1, ...m.hourly);
      const W = 560;
      const H = 135;
      const slot = (W - 36) / 24;
      const bars = m.hourly.map((c, h) => {
        const bh = (c / maxH) * 86;
        const x = 22 + h * slot;
        const y = 104 - bh;
        const isPeak = c === maxH && maxH > 0;
        return `<rect x="${x + 2}" y="${y}" width="${Math.max(4, slot - 4)}" height="${Math.max(1, bh)}" fill="${isPeak ? ct.peak : ct[state.activeGroup]}" stroke="${ct.border}" stroke-width="1"/>
          ${h % 3 === 0 ? `<text x="${x + slot / 2}" y="122" text-anchor="middle" fill="${ct.ink}" font-size="10" font-weight="700">${h}h</text>` : ''}`;
      }).join('');

      const partners = (m.top_partners || []).filter((pt) => state.memberMaps[state.activeGroup].has(pt.id));
      detailView.innerHTML = `
        <div class="detail-back-row">
          <button type="button" class="skew-btn skew-btn-white" id="personalBackBtn">
            <span class="unskew">← 返回全部群友</span>
          </button>
          <button type="button" class="skew-btn skew-btn-yellow" id="savePersonalPng"><span class="unskew">保存总结图片 ↓</span></button>
        </div>
        <div class="personal-hero">
          <span class="avatar-chip" style="background:${avatarColor(m.id)}">${avatarContent(m)}</span>
          <div class="personal-hero-info">
            <div class="personal-name">${escapeHtml(m.name)}</div>
            <div class="personal-rank-line">${escapeHtml(GROUP_LABELS[state.activeGroup])} · 第 <strong>#${m.rank}</strong> 名 · 占本群 <strong>${m.share_pct.toFixed(2)}%</strong></div>
          </div>
        </div>
        <section class="draw-ticket" aria-label="年报抽奖">
          <div>
            <strong>★ 凭专属编号参加年报抽奖（1/17 截止）</strong>
            <div class="draw-code">${escapeHtml(drawCode(m))}</div>
          </div>
          <div class="draw-actions">
            <button type="button" class="draw-copy">一键复制</button>
            <a class="draw-form-btn" href="${DRAW_FORM_URL}" target="_blank" rel="noopener noreferrer">填写抽奖问卷 ↗</a>
          </div>
          <span role="status"></span>
        </section>
        <div class="personal-grid-9">
          <div class="p9-cell"><span>发言条数</span><strong>${fmt(m.messages)}</strong></div>
          <div class="p9-cell"><span>发言天数</span><strong>${fmt(m.active_days)}</strong></div>
          <div class="p9-cell"><span>最长连续天数</span><strong>${fmt(m.longest_streak)}</strong></div>
          <div class="p9-cell"><span>表情包次数</span><strong>${fmt(m.stickers)}</strong></div>
          <div class="p9-cell"><span>表情包种类</span><strong>${fmt(m.unique_stickers)}</strong></div>
          <div class="p9-cell"><span>普通图片</span><strong>${fmt(m.plain_images)}</strong></div>
          <div class="p9-cell"><span>引用回复</span><strong>${fmt(m.replies)}</strong></div>
          <div class="p9-cell"><span>@ 群友次数</span><strong>${fmt(m.mentions)}</strong></div>
          <div class="p9-cell"><span>凌晨 0–6 时发言</span><strong>${fmt(m.night_messages)}</strong></div>
        </div>
        <div class="personal-subcard">
          <h4>个人 24 小时发言分布</h4>
          <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="个人 24 小时发言柱状图">${bars}</svg>
        </div>
        <div class="personal-subcard">
          <h4>复读参与</h4>
          <div class="repeat-row">
            <span>发起复读 <strong>${fmt(m.repeat_initiated)}</strong> 次</span>
            <span>跟读 <strong>${fmt(m.repeat_followed)}</strong> 次</span>
          </div>
        </div>
        <div class="personal-subcard">
          <h4>本群常互动 Top 3</h4>
          ${partners.length ? `<div class="partner-top3">${partners.map((pt) => `
            <button type="button" class="partner-btn" data-jump-partner="${escapeHtml(pt.id)}">
              <span class="partner-btn-name">${escapeHtml(memberName(pt.id))}</span>
              <span class="partner-btn-count">${fmt(pt.count)} 次互动 →</span>
            </button>
          `).join('')}</div>` : '<p class="chart-caption">暂无互动记录</p>'}
        </div>
      `;
      const saveBtn = document.getElementById('savePersonalPng');
      const ticket = detailView.querySelector('.draw-ticket');
      ticket.querySelector('button').addEventListener('click', () => copyDrawCode(ticket));
      const group = state.activeGroup;
      saveBtn.addEventListener('click', () => savePersonalPng(saveBtn, m, group));
    } else {
      listView.hidden = false;
      detailView.hidden = true;
      const q = state.personalSearch.trim().toLowerCase();
      const sortKey = state.personalSort;
      const unit = METRIC_META[sortKey].unit;
      const items = [...g.members]
        .filter((m) => !q || m.name.toLowerCase().includes(q))
        .sort((a, b) => (b[sortKey] || 0) - (a[sortKey] || 0));
      document.getElementById('memberListCount').textContent = `${fmt(items.length)} 人`;
      const listEl = document.getElementById('personalMemberList');
      if (!items.length) {
        listEl.innerHTML = '<div class="empty-inline" style="grid-column:1/-1">没找到这位群友，试试其他昵称吧</div>';
      } else {
        listEl.innerHTML = items.map((m, idx) => `
          <button type="button" class="member-pick-btn" data-pick-member="${escapeHtml(m.id)}">
            <span class="word-rank">#${idx + 1}</span>
            <span class="avatar-chip" style="width:28px;height:28px;font-size:12px;background:${avatarColor(m.id)}">${avatarContent(m)}</span>
            <span class="member-pick-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
            <span class="member-pick-val">${fmt(m[sortKey] || 0)}<small style="font-size:10px;color:var(--ink-muted)">${unit}</small></span>
          </button>
        `).join('');
      }
    }
  }

  // ===== Event Wiring =====
  function bindEvents() {
    const themeBtn = document.getElementById('recapThemeToggleBtn');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        window.ACA_THEME?.toggle('user');
      });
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
    // Group switchers (synchronized everywhere)
    document.addEventListener('click', (e) => {
      const sw = e.target.closest('[data-group-switch]');
      if (sw) {
        setActiveGroup(sw.dataset.groupSwitch);
        return;
      }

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
        return;
      }

      const kwWord = e.target.closest('[data-kw-word]');
      if (kwWord) {
        state.selectedWord = {
          word: kwWord.dataset.kwWord,
          count: Number(kwWord.dataset.kwCount),
          users: Number(kwWord.dataset.kwUsers || 0),
          rank: Number(kwWord.dataset.kwRank)
        };
        updateCloudSelection();
        return;
      }


      const stickerCard = e.target.closest('[data-sticker-idx]');
      if (stickerCard) {
        openStickerPreview(Number(stickerCard.dataset.stickerIdx));
      }
    });

    // Member metric tabs
    document.getElementById('memberMetricTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-metric]');
      if (!btn || state.memberMetric === btn.dataset.metric) return;
      state.memberMetric = btn.dataset.metric;
      renderMembersSection();
    });

    // Open dialogs
    document.getElementById('openAllMembersBtn').addEventListener('click', () => openPersonalDialog(null, state.memberMetric));
    document.getElementById('openPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('heroPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('memoriesPersonalBtn').addEventListener('click', () => openPersonalDialog(null));
    document.getElementById('printRecapBtn').addEventListener('click', () => window.print());

    // Native <dialog> close + backdrop dismiss
    document.querySelectorAll('dialog.recap-dialog').forEach((dlg) => {
      dlg.querySelectorAll('[data-dialog-close]').forEach((btn) => {
        btn.addEventListener('click', () => dlg.close());
      });
      dlg.addEventListener('click', (e) => {
        if (e.target === dlg) dlg.close();
      });
    });

    // Timeline scope & view tabs
    document.getElementById('timelineScopeSwitcher').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tl-scope]');
      if (!btn || state.timelineScope === btn.dataset.tlScope) return;
      state.timelineScope = btn.dataset.tlScope;
      state.timelineIdx = -1;
      renderTimelineSection();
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
        const v = p.count ?? p.total ?? 0;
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

    // Interaction controls
    document.getElementById('interactionModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-inter-mode]');
      if (!btn || state.interMode === btn.dataset.interMode) return;
      state.interMode = btn.dataset.interMode;
      state.selectedPairKey = null;
      state.pairPage = 1;
      renderInteractionSection();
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

    // Keywords controls
    document.getElementById('keywordViewTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-kw-view]');
      if (!btn || state.kwView === btn.dataset.kwView) return;
      state.kwView = btn.dataset.kwView;
      renderKeywordsSection();
    });
    document.getElementById('phrasePrevBtn').addEventListener('click', () => {
      if (state.phrasePage > 1) { state.phrasePage -= 1; renderKeywordsSection(); }
    });
    document.getElementById('phraseNextBtn').addEventListener('click', () => {
      state.phrasePage += 1;
      renderKeywordsSection();
    });


    // Personal dialog controls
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

    // Section scroll spy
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
        flake.src = '../assets/thumbs/mascot-' + sprites[i % sprites.length] + '.webp';
        flake.alt = '';
        flake.decoding = 'async';
        const depth = Math.random();
        const duration = 36 - depth * 16;
        // Stagger both axes so the viewport starts filled without a synchronized wave.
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

  function initDrawFloater() {
    const floater = document.getElementById('drawFloater');
    const actionBtn = document.getElementById('drawFloaterAction');
    const closeBtn = document.getElementById('drawFloaterClose');
    const barEl = floater?.querySelector('.draw-floater-bar');
    if (!floater || !actionBtn || !closeBtn) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const EDGE_PAD = 8;
    const SHADOW_PAD = 6;
    const ANGLE = 0.62; // ~35.5 deg diagonal glide

    let x = 0;
    let y = 0;
    let width = 0;
    let height = 0;
    let vx = 0;
    let vy = 0;
    let toneIdx = 0;
    let hoverPaused = false;
    let focusPaused = false;
    let dismissed = false;
    let rafId = 0;
    let lastTs = 0;

    function baseSpeed() {
      return mobileCharts.matches ? 54 : 76;
    }

    function hasOpenDialog() {
      return Boolean(document.querySelector('dialog.recap-dialog[open]'));
    }

    function bounds() {
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      return {
        minX: EDGE_PAD,
        minY: EDGE_PAD,
        maxX: Math.max(EDGE_PAD, vw - width - EDGE_PAD - SHADOW_PAD),
        maxY: Math.max(EDGE_PAD, vh - height - EDGE_PAD - SHADOW_PAD)
      };
    }

    function measure() {
      width = floater.offsetWidth || 256;
      height = floater.offsetHeight || 148;
    }

    function renderPos() {
      floater.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }

    function clampToViewport() {
      measure();
      const b = bounds();
      x = Math.min(b.maxX, Math.max(b.minX, x));
      y = Math.min(b.maxY, Math.max(b.minY, y));
      renderPos();
    }

    function syncMotion() {
      const userPaused = hoverPaused || focusPaused;
      floater.classList.toggle('is-paused', userPaused);
      const shouldPause = dismissed || reduced.matches || document.hidden || userPaused || hasOpenDialog();
      if (shouldPause) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        lastTs = 0;
        return;
      }
      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      rafId = 0;
      if (dismissed || reduced.matches || document.hidden || hoverPaused || focusPaused || hasOpenDialog()) {
        lastTs = 0;
        return;
      }
      if (!lastTs) lastTs = now;
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const b = bounds();
      x += vx * dt;
      y += vy * dt;

      let bounced = false;
      if (b.maxX > b.minX) {
        if (x <= b.minX) {
          x = b.minX;
          vx = Math.abs(vx);
          bounced = true;
        } else if (x >= b.maxX) {
          x = b.maxX;
          vx = -Math.abs(vx);
          bounced = true;
        }
      } else {
        x = b.minX;
      }

      if (b.maxY > b.minY) {
        if (y <= b.minY) {
          y = b.minY;
          vy = Math.abs(vy);
          bounced = true;
        } else if (y >= b.maxY) {
          y = b.maxY;
          vy = -Math.abs(vy);
          bounced = true;
        }
      } else {
        y = b.minY;
      }

      if (bounced) {
        toneIdx = (toneIdx + 1) % 3;
        floater.dataset.bounceTone = String(toneIdx);
      }

      renderPos();
      rafId = requestAnimationFrame(tick);
    }

    function openSearchFromFloater() {
      hoverPaused = false;
      focusPaused = false;
      if (document.activeElement && floater.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      openPersonalDialog(null);
      const searchInput = document.getElementById('memberSearchInput');
      if (searchInput && !mobileCharts.matches) {
        requestAnimationFrame(() => searchInput.focus());
      }
      syncMotion();
    }

    floater.hidden = false;
    measure();
    const b = bounds();
    x = Math.max(b.minX, b.maxX - 20);
    y = Math.max(b.minY, b.maxY - 28);
    const sp = baseSpeed();
    vx = -Math.cos(ANGLE) * sp;
    vy = -Math.sin(ANGLE) * sp;
    floater.dataset.bounceTone = '0';
    if (!reduced.matches) renderPos();

    floater.addEventListener('pointerenter', () => {
      hoverPaused = true;
      syncMotion();
    });
    floater.addEventListener('pointerleave', () => {
      hoverPaused = false;
      syncMotion();
    });
    floater.addEventListener('mouseenter', () => {
      hoverPaused = true;
      syncMotion();
    });
    floater.addEventListener('mouseleave', () => {
      hoverPaused = false;
      syncMotion();
    });
    floater.addEventListener('focusin', (e) => {
      if (e.target && e.target.matches?.(':focus-visible')) {
        focusPaused = true;
        syncMotion();
      }
    });
    floater.addEventListener('focusout', (e) => {
      if (!floater.contains(e.relatedTarget)) {
        focusPaused = false;
        syncMotion();
      }
    });

    actionBtn.addEventListener('click', openSearchFromFloater);
    if (barEl) {
      barEl.addEventListener('click', (e) => {
        if (e.target.closest('#drawFloaterClose')) return;
        openSearchFromFloater();
      });
    }
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissed = true;
      syncMotion();
      floater.hidden = true;
    });

    document.querySelectorAll('dialog.recap-dialog').forEach((dlg) => {
      dlg.addEventListener('close', syncMotion);
    });
    window.addEventListener('acahku:dialogtoggle', syncMotion);
    document.addEventListener('visibilitychange', syncMotion);
    window.addEventListener('resize', () => {
      if (dismissed || reduced.matches) return;
      const curSpeed = baseSpeed();
      const signX = vx < 0 ? -1 : 1;
      const signY = vy < 0 ? -1 : 1;
      vx = signX * Math.cos(ANGLE) * curSpeed;
      vy = signY * Math.sin(ANGLE) * curSpeed;
      clampToViewport();
    });
    reduced.addEventListener('change', () => {
      if (reduced.matches) {
        floater.style.transform = '';
      } else {
        clampToViewport();
      }
      syncMotion();
    });

    syncMotion();
  }

  async function init() {
    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
    } catch (err) {
      console.error('Failed to load recap data:', err);
      document.getElementById('loadError').hidden = false;
      return;
    }

    GROUP_KEYS.forEach((k) => {
      state.memberMaps[k] = new Map((state.data.groups[k]?.members || []).map((m) => [m.id, m]));
    });

    state.timelineIdx = -1;
    initChibiSnow();
    bindEvents();
    renderHeroAndOverview();
    renderTimelineSection();
    setActiveGroup(getInitialGroupFromUrl(), { fromInit: true });
    initDrawFloater();
  }

  init();
})();
