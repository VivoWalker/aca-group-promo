(function () {
  'use strict';

  const data = window.ACA_DATA;
  if (!data) return;

  const { site, officialAdmins, categories, groups, updateLogs } = data;
  const zhConv = window.ACA_ZH || {
    toTraditional: (s) => String(s ?? ''),
    toSimplified: (s) => String(s ?? '')
  };
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compactHudQuery = window.matchMedia('(max-width: 720px), (pointer: coarse) and (max-height: 500px)');
  const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
  const isWeChatBrowser = /MicroMessenger/i.test(navigator.userAgent);
  document.documentElement.classList.toggle('is-wechat-browser', isWeChatBrowser);

  const BASE_TITLE = '港大 ACG 同好群指南 · 香港大学动漫联盟 ACAHKU';
  const BASE_DESC = '香港大学动漫联盟（ACAHKU）官方同好群目录：按兴趣圈层与关键词快速发现港大校内二游、番剧、轻小说、音游、偶像、板绘、COS 与跑团社群，支持扫码直达与官方总群引导。';

  let detailSlide = null;
  let activeViewTransition = null;
  let triggerConfettiBurst = null;

  // ===== State =====
  const state = {
    lang: 'hans',
    category: 'all',
    platform: 'all',
    sort: 'random',
    query: '',
    randomOrder: new Map(),
    detailNavIds: [],
    activeGroupId: null,
    activeAdminId: officialAdmins[0].id,
    posterView: false,
    officialMode: 'join',
    recapIndex: null,
    lastFocusedEl: null
  };

  // ===== DOM References =====
  const els = {
    introCurtain: document.getElementById('introCurtain'),
    jongSecretBtn: document.getElementById('jongSecretBtn'),
    feverCutin: document.getElementById('feverCutin'),
    feverExitBtn: document.getElementById('feverExitBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    langToggleBtn: document.getElementById('langToggleBtn'),
    langToggleLabel: document.getElementById('langToggleLabel'),
    topUpdateTag: document.getElementById('topUpdateTag'),
    topSubmitLink: document.getElementById('topSubmitLink'),
    bannerSubmitLink: document.getElementById('bannerSubmitLink'),
    heroStats: document.getElementById('heroStats'),
    officialAdminStrip: document.getElementById('officialAdminStrip'),
    openPosterBtn: document.getElementById('openPosterBtn'),

    hudNav: document.querySelector('.hud-nav'),
    searchInput: document.getElementById('searchInput'),
    searchClear: document.getElementById('searchClear'),
    filterToggle: document.getElementById('filterToggle'),
    platformControl: document.getElementById('platformControl'),
    sortControl: document.getElementById('sortControl'),
    sortRandomBtn: document.getElementById('sortRandomBtn'),
    categoryChips: document.getElementById('categoryChips'),
    resultReadout: document.getElementById('resultReadout'),

    main: document.querySelector('.main-content'),
    filterSummary: document.getElementById('filterSummary'),
    filterDescription: document.getElementById('filterDescription'),
    clearFiltersBtn: document.getElementById('clearFiltersBtn'),
    cardGrid: document.getElementById('cardGrid'),
    emptyHint: document.getElementById('emptyHint'),
    broaderHint: document.getElementById('broaderHint'),
    broadenBtn: document.getElementById('broadenBtn'),
    emptyState: document.getElementById('emptyState'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    emptyOfficialBtn: document.getElementById('emptyOfficialBtn'),
    submitNozomiBtn: document.getElementById('submitNozomiBtn'),

    circleCutin: document.getElementById('circleCutin'),
    cutinNumber: document.getElementById('cutinNumber'),
    detailScroll: document.querySelector('#detailOverlay .detail-scroll'),
    detailOverlay: document.getElementById('detailOverlay'),
    detailClose: document.getElementById('detailClose'),
    detailCoverWrap: document.getElementById('detailCoverWrap'),
    detailBadges: document.getElementById('detailBadges'),
    detailTitle: document.getElementById('detailTitle'),
    detailTags: document.getElementById('detailTags'),
    detailDesc: document.getElementById('detailDesc'),
    detailMeta: document.getElementById('detailMeta'),
    detailRecapCard: document.getElementById('detailRecapCard'),
    detailQrFrame: document.querySelector('#detailOverlay .qr-frame'),
    detailQrTip: document.getElementById('detailQrTip'),
    detailCopyQqBtn: document.getElementById('detailCopyQqBtn'),
    detailCopyQqLabel: document.getElementById('detailCopyQqLabel'),
    detailDownloadBtn: document.getElementById('detailDownloadBtn'),
    detailCopyBtn: document.getElementById('detailCopyBtn'),
    detailNavBar: document.getElementById('detailNavBar'),
    detailPrevBtn: document.getElementById('detailPrevBtn'),
    detailNextBtn: document.getElementById('detailNextBtn'),
    detailNavPos: document.getElementById('detailNavPos'),

    officialOverlay: document.getElementById('officialOverlay'),
    officialClose: document.getElementById('officialClose'),
    officialModeTabs: document.getElementById('officialModeTabs'),
    officialJoinPane: document.getElementById('officialJoinPane'),
    officialRecapPane: document.getElementById('officialRecapPane'),
    officialTabs: document.getElementById('officialTabs'),
    officialQrBox: document.getElementById('officialQrBox'),
    officialQrFrame: document.querySelector('#officialQrBox .qr-frame'),
    officialAdminHandle: document.getElementById('officialAdminHandle'),
    officialDownloadBtn: document.getElementById('officialDownloadBtn'),
    officialPosterToggle: document.getElementById('officialPosterToggle'),
    officialPosterToggleLabel: document.getElementById('officialPosterToggleLabel'),
    heroRecapSticker: document.getElementById('heroRecapSticker'),

    updateLogTrigger: document.getElementById('updateLogTrigger'),
    footerUpdateTrigger: document.getElementById('footerUpdateTrigger'),
    updateLogOverlay: document.getElementById('updateLogOverlay'),
    updateLogClose: document.getElementById('updateLogClose'),
    updateLogList: document.getElementById('updateLogList'),

    toast: document.getElementById('toast')
  };
  const modalOverlays = [els.detailOverlay, els.officialOverlay, els.updateLogOverlay];
  const backgroundControls = document.querySelectorAll('.stage-hero, .hud-nav, .main-content, .page-footer, #feverExitBtn');

  function detectInitialLang() {
    const param = (new URLSearchParams(window.location.search).get('lang') || '').toLowerCase();
    if (['hant', 'zh-hant', 'tc', 'hk', 'tw'].includes(param)) return 'hant';
    if (['hans', 'zh-hans', 'sc', 'cn'].includes(param)) return 'hans';
    try {
      const saved = localStorage.getItem('acahku_lang');
      if (saved === 'hant' || saved === 'hans') return saved;
    } catch (_) {}
    const locales = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
    for (const rawLoc of locales) {
      const loc = String(rawLoc || '').toLowerCase();
      if (!loc) continue;
      if (loc.startsWith('zh-hk') || loc.startsWith('zh-tw') || loc.startsWith('zh-mo') || loc.includes('hant')) {
        return 'hant';
      }
      if (loc.startsWith('zh-cn') || loc.startsWith('zh-sg') || loc.includes('hans')) {
        return 'hans';
      }
    }
    return 'hans';
  }

  function zh(text) {
    const s = text == null ? '' : String(text);
    return state.lang === 'hant' ? zhConv.toTraditional(s) : s;
  }

  function normSearch(text) {
    return zhConv.toSimplified(String(text || '').normalize('NFKC')).toLowerCase();
  }

  const DYNAMIC_CONTAINER_IDS = new Set([
    'heroStats', 'officialAdminStrip', 'categoryChips', 'resultReadout', 'cardGrid',
    'detailBadges', 'detailTitle', 'detailTags', 'detailDesc', 'detailMeta', 'detailRecapCard',
    'detailQrTip', 'detailCopyQqLabel', 'detailNavPos', 'officialTabs',
    'officialAdminHandle', 'officialPosterToggleLabel', 'officialRecapPane',
    'updateLogList', 'toast', 'themeToggleBtn', 'langToggleBtn'
  ]);
  const staticTextNodes = [];
  const staticAttrNodes = [];
  const I18N_ATTRS = ['placeholder', 'aria-label', 'title', 'data-loading-text'];

  function isExcludedFromStaticI18n(node) {
    let cur = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (cur && cur !== document.body) {
      if (
        cur.tagName === 'SCRIPT' ||
        cur.tagName === 'STYLE' ||
        cur.tagName === 'SVG' ||
        cur.hasAttribute('data-no-convert') ||
        DYNAMIC_CONTAINER_IDS.has(cur.id)
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function snapshotStaticDom() {
    if (!document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const val = node.nodeValue;
      if (!val || !/[\u4e00-\u9fff]/.test(val)) continue;
      if (!isExcludedFromStaticI18n(node)) {
        staticTextNodes.push({ node, source: val });
      }
    }
    document.body.querySelectorAll('*').forEach((el) => {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'SVG') return;
      if (isExcludedFromStaticI18n(el)) return;
      I18N_ATTRS.forEach((attr) => {
        const val = el.getAttribute(attr);
        if (val && /[\u4e00-\u9fff]/.test(val)) {
          staticAttrNodes.push({ el, attr, source: val });
        }
      });
    });
  }

  function syncPageTitle() {
    if (state.activeGroupId && els.detailOverlay && !els.detailOverlay.hidden) {
      const activeGroup = groups.find((g) => g.id === state.activeGroupId);
      if (activeGroup) {
        document.title = `${zh(activeGroup.name)} · ${zh(BASE_TITLE)}`;
        return;
      }
    }
    document.title = zh(BASE_TITLE);
  }

  function motionAllowed() {
    return !reducedMotionQuery.matches && !document.hidden;
  }

  function onMotionInterrupted(callback) {
    const stop = () => {
      if (!motionAllowed()) callback();
    };
    if (reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener('change', stop);
    } else {
      reducedMotionQuery.addListener(stop);
    }
    document.addEventListener('visibilitychange', stop);
  }

  function canUseViewTransition() {
    return typeof document.startViewTransition === 'function' &&
      motionAllowed() && !coarsePointerQuery.matches && els.introCurtain.hidden && els.feverCutin.hidden;
  }

  function isTouchActivation(event) {
    return event.pointerType === 'touch' ||
      (!event.pointerType && event.detail > 0 && coarsePointerQuery.matches);
  }

  function cancelViewTransition(keepDirectoryUpdate = true) {
    if (!activeViewTransition) return false;
    const { transition, finish, completeDirectoryUpdate } = activeViewTransition;
    transition.skipTransition();
    finish();
    if (keepDirectoryUpdate) completeDirectoryUpdate?.();
    return true;
  }

  function runViewTransition(update, { prepare, afterUpdate, cleanup, opensDetail = false, isDirectory = false }) {
    const interrupted = cancelViewTransition(!isDirectory);
    if (interrupted || !canUseViewTransition()) {
      update(false);
      return;
    }

    prepare();
    let updated = false;
    function applyUpdate(animated) {
      if (updated) return;
      updated = true;
      update(animated);
    }

    const job = {
      opensDetail,
      completeDirectoryUpdate: isDirectory ? () => applyUpdate(false) : null,
      finish() {
        if (activeViewTransition !== job) return;
        activeViewTransition = null;
        cleanup();
      }
    };
    activeViewTransition = job;

    try {
      job.transition = document.startViewTransition(() => {
        // A skipped transition still calls its update callback later.
        if (activeViewTransition !== job) return;
        applyUpdate(true);
        afterUpdate?.();
      });
    } catch (_) {
      job.finish();
      applyUpdate(false);
      return;
    }
    job.transition.ready.catch(() => {});
    job.transition.finished.then(job.finish, (error) => {
      job.finish();
      console.error(error);
    });
  }

  function alignDirectory() {
    // Sticky navigation stays at y=0 even when the first result is far above it.
    const delta = els.main.getBoundingClientRect().top - els.hudNav.getBoundingClientRect().height;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
  }

  function transitionDirectory() {
    alignDirectory();
    const root = document.documentElement;
    runViewTransition(() => renderDirectory(false), {
      isDirectory: true,
      prepare: () => root.classList.add('is-transitioning-directory'),
      cleanup: () => root.classList.remove('is-transitioning-directory')
    });
  }

  // ===== Inline SVG Helpers =====
  function createSvg(paths, viewBox = '0 0 24 24', fill = 'none') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('aria-hidden', 'true');
    if (fill === 'currentColor') {
      svg.setAttribute('fill', 'currentColor');
    } else {
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2.2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
    }
    svg.innerHTML = paths;
    return svg;
  }

  function platformIcon(platform) {
    if (platform === 'QQ群') {
      return createSvg(
        '<path d="M12 2.5c-3.4 0-5.6 2.5-5.6 6.2 0 .6.1 1.2.2 1.8-.9 1.1-1.6 2.5-1.6 3.7 0 .7.4 1.1.9.9.4-.2.8-.7 1.1-1.3.4.9 1.1 1.6 1.9 2.1-.8.4-1.4.9-1.4 1.5 0 .8 1.2 1.3 2.7 1.3.8 0 1.4-.1 1.8-.4.4.3 1 .4 1.8.4 1.5 0 2.7-.5 2.7-1.3 0-.6-.6-1.1-1.4-1.5.8-.5 1.5-1.2 1.9-2.1.3.6.7 1.1 1.1 1.3.5.2.9-.2.9-.9 0-1.2-.7-2.6-1.6-3.7.1-.6.2-1.2.2-1.8 0-3.7-2.2-6.2-5.6-6.2Z"/>',
        '0 0 24 24',
        'currentColor'
      );
    }
    return createSvg(
      '<path d="M9.5 4C5.4 4 2 6.8 2 10.3c0 2 1.1 3.8 2.9 5l-.7 2.2 2.4-1.2c.9.3 1.9.4 2.9.4.3 0 .6 0 .9-.1-.2-.6-.3-1.2-.3-1.8 0-3.2 3-5.8 6.8-5.8.4 0 .8 0 1.2.1C17.4 6.2 13.8 4 9.5 4Zm7 6.4c-3.1 0-5.6 2.1-5.6 4.7s2.5 4.7 5.6 4.7c.7 0 1.4-.1 2-.3l1.9 1-.5-1.8c1.3-.9 2.1-2.2 2.1-3.6 0-2.6-2.5-4.7-5.5-4.7Z"/>',
      '0 0 24 24',
      'currentColor'
    );
  }

  function qrSvgIcon() {
    return createSvg(
      '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3z"/><path d="M18 14h3v3"/><path d="M14 21h7v-2"/>'
    );
  }

  // ===== Utilities =====
  function shuffleGroups() {
    const ids = groups.map((g) => g.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    state.randomOrder.clear();
    ids.forEach((id, index) => state.randomOrder.set(id, index));
  }

  function buildZineCover(group) {
    const wrap = document.createElement('div');
    wrap.className = 'card-cover-zine';

    const code = document.createElement('span');
    code.className = 'zine-code';
    code.setAttribute('aria-hidden', 'true');
    code.textContent = `${group.fallbackCode || 'ACG'} // ${group.no}`;

    const sub = document.createElement('span');
    sub.className = 'zine-sub';
    sub.textContent = `${group.fallbackSub || 'CIRCLE'} // NO.${group.no}`;

    const title = document.createElement('span');
    title.className = 'zine-title';
    title.textContent = zh(group.name);

    wrap.appendChild(code);
    wrap.appendChild(sub);
    wrap.appendChild(title);
    return wrap;
  }

  let toastTimer = null;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 2400);
  }

  function downloadImage(src, baseName, qrFrameEl) {
    if (isWeChatBrowser) {
      if (qrFrameEl) {
        qrFrameEl.classList.remove('is-wx-hint');
        void qrFrameEl.offsetWidth;
        qrFrameEl.classList.add('is-wx-hint');
        setTimeout(() => qrFrameEl.classList.remove('is-wx-hint'), 1000);
      }
      showToast(zh('微信内请直接长按上方图片识别或保存到相册'));
      return;
    }
    const path = new URL(src, document.baseURI).pathname;
    const ext = path.match(/\.([a-z\d]+)$/i)?.[1] || 'jpg';
    const a = document.createElement('a');
    a.href = src;
    a.download = `${baseName}.${ext}`;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function copyText(text, successMsg, failMsg) {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch (_) {
        // Some embedded browsers require the selection-based fallback.
      }
    }
    if (!copied) copied = fallbackCopy(text);
    showToast(copied ? successMsg : failMsg);
  }

  function copyShareLink(groupId) {
    const shareUrl = `${window.location.origin}${window.location.pathname}#group=${encodeURIComponent(groupId)}`;
    copyText(shareUrl, zh('已复制该群直达链接！'), zh('复制失败，请手动复制地址栏链接'));
  }

  function fallbackCopy(text) {
    const previous = document.activeElement;
    const input = document.createElement('textarea');
    input.value = text;
    input.readOnly = true;
    input.tabIndex = -1;
    input.style.position = 'fixed';
    input.style.top = '0';
    input.style.left = '0';
    input.style.opacity = '0';
    (getOpenModal() || document.body).appendChild(input);
    try {
      input.focus({ preventScroll: true });
      input.select();
      return document.execCommand('copy');
    } catch (_) {
      return false;
    } finally {
      input.remove();
      previous?.focus({ preventScroll: true });
    }
  }

  // ===== Render Hero Stats & Break-Out Chibi Stage =====
  function renderHeroAndSiteInfo() {
    els.topUpdateTag.textContent = site.lastUpdatedShort;
    els.topSubmitLink.href = site.submitUrl;
    els.bannerSubmitLink.href = site.submitUrl;

    const wechatCount = groups.filter((g) => g.platform === '微信群').length;
    const qqCount = groups.filter((g) => g.platform === 'QQ群').length;

    els.heroStats.innerHTML = `
      <button type="button" class="skew-btn skew-btn-cobalt"><span class="unskew">
        ${zh(`浏览 ${groups.length} 个群`)}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7"/></svg>
      </span></button>
      <span class="stat-chip"><span class="unskew">${zh('微信')} <strong>${wechatCount}</strong> / QQ <strong>${qqCount}</strong></span></span>
      <span class="stat-chip stat-chip-coral"><span class="unskew">UPDATED <strong>${site.lastUpdatedLabel}</strong></span></span>
    `;
    els.heroStats.querySelector('button').addEventListener('click', () => {
      els.hudNav.focus({ preventScroll: true });
      els.hudNav.scrollIntoView({ behavior: motionAllowed() ? 'smooth' : 'instant' });
    });
  }

  const MASCOT_QUIPS = {
    weber: ['百合最高！📖', '今天安利哪本百合？', '点我领总群二维码~'],
    johanna: ['薄荷巧克力最棒🍨', '欢迎港大新生来找我！', '学生证/Offer 截图就行~'],
    dora: ['……？', '你在找哪个同好群？', '点我扫码进总群！'],
    nozomi: ['\\\\ ACA // 应援打 call！', '快来投稿你的神仙群！', 'KIRAMEKI ★ 全力应援！']
  };
  const mascotQuipState = new WeakMap();

  function showMascotQuip(slotEl, adminId, autoHideMs = 0) {
    if (!slotEl) return;
    const bubble = slotEl.querySelector('.mascot-quip');
    const lines = MASCOT_QUIPS[adminId];
    if (!bubble || !lines || !lines.length) return;

    const prev = mascotQuipState.get(slotEl) || { idx: -1, timer: null };
    if (prev.timer) clearTimeout(prev.timer);
    const nextIdx = (prev.idx + 1) % lines.length;
    bubble.textContent = zh(lines[nextIdx]);
    bubble.classList.add('is-visible');

    let timer = null;
    if (autoHideMs > 0) {
      timer = setTimeout(() => {
        bubble.classList.remove('is-visible');
      }, autoHideMs);
    }
    mascotQuipState.set(slotEl, { idx: nextIdx, timer });
  }

  function hideMascotQuip(slotEl) {
    if (!slotEl) return;
    const prev = mascotQuipState.get(slotEl);
    if (prev && prev.timer) clearTimeout(prev.timer);
    const bubble = slotEl.querySelector('.mascot-quip');
    if (bubble) bubble.classList.remove('is-visible');
  }

  function bindMascotQuip(slot, adminId) {
    const bubble = slot.querySelector('.mascot-quip');
    let pointerOver = false;

    const reveal = () => {
      if (!bubble.classList.contains('is-visible')) showMascotQuip(slot, adminId);
    };
    slot.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      pointerOver = true;
      reveal();
    });
    slot.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      pointerOver = false;
      if (!slot.matches(':focus-visible')) hideMascotQuip(slot);
    });
    slot.addEventListener('focus', () => {
      if (slot.matches(':focus-visible')) reveal();
    });
    slot.addEventListener('blur', () => {
      if (!pointerOver) hideMascotQuip(slot);
    });
  }

  function renderOfficialStrip() {
    els.officialAdminStrip.innerHTML = '';
    const frag = document.createDocumentFragment();
    officialAdmins.forEach((admin) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chibi-slot';
      btn.setAttribute('data-admin-id', admin.id);
      btn.setAttribute('aria-label', zh(`点击获取群管 ${admin.name} 的微信二维码`));

      const quip = document.createElement('span');
      quip.className = 'mascot-quip';
      quip.setAttribute('aria-hidden', 'true');

      const img = document.createElement('img');
      img.className = 'chibi-sticker';
      img.src = admin.avatar;
      img.alt = zh(`${admin.name} Q版看板娘`);
      img.loading = 'eager';

      const plate = document.createElement('span');
      plate.className = 'chibi-plate';

      const plateInner = document.createElement('span');
      plateInner.className = 'unskew';
      plateInner.textContent = admin.name;

      const arrow = document.createElement('span');
      arrow.className = 'chibi-plate-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '▸';
      plateInner.appendChild(arrow);

      plate.appendChild(plateInner);
      btn.appendChild(quip);
      btn.appendChild(img);
      btn.appendChild(plate);

      bindMascotQuip(btn, admin.id);
      btn.addEventListener('click', () => openOfficialModal(admin.id, false, btn));
      frag.appendChild(btn);
    });
    els.officialAdminStrip.appendChild(frag);
  }

  function renderCategoryChips() {
    els.categoryChips.innerHTML = '';
    const frag = document.createDocumentFragment();
    categories.forEach((cat) => {
      const count =
        cat.id === 'all'
          ? groups.length
          : groups.filter((g) => g.categories.includes(cat.id)).length;

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'cat-tab';
      chip.dataset.category = cat.id;

      const inner = document.createElement('span');
      inner.className = 'unskew';

      const label = document.createElement('span');
      label.textContent = zh(cat.label);

      const badge = document.createElement('span');
      badge.className = 'cat-count';
      badge.textContent = String(count);

      inner.appendChild(label);
      inner.appendChild(badge);
      chip.appendChild(inner);
      frag.appendChild(chip);
    });
    els.categoryChips.appendChild(frag);
    syncPressedButtons(els.categoryChips, 'category', state.category);
  }

  function syncPressedButtons(container, key, activeValue) {
    container.querySelectorAll('button').forEach((button) => {
      const pressed = button.dataset[key] === activeValue;
      button.classList.toggle('active', pressed);
      button.setAttribute('aria-pressed', String(pressed));
    });
  }

  function renderUpdateLogs() {
    els.updateLogList.innerHTML = '';
    const frag = document.createDocumentFragment();
    updateLogs.forEach((item) => {
      const li = document.createElement('li');
      li.className = 'update-item';

      const time = document.createElement('time');
      time.className = 'update-time';
      time.dateTime = item.iso;
      time.textContent = item.time;

      const text = document.createElement('span');
      text.className = 'update-text';
      text.textContent = zh(item.text);

      li.appendChild(time);
      li.appendChild(text);
      frag.appendChild(li);
    });
    els.updateLogList.appendChild(frag);
  }

  // ===== Filtering & Directory Grid =====
  function selectedTag() {
    const query = normSearch(state.query.trim());
    return query.startsWith('#') ? query.slice(1).trim() : '';
  }

  function getFilteredGroups({ category = state.category, platform = state.platform } = {}) {
    const rawQuery = normSearch(state.query.trim());
    const exactTag = selectedTag();
    const tokens = rawQuery ? rawQuery.split(/\s+/) : [];

    const filtered = groups.filter((g) => {
      if (category !== 'all' && !g.categories.includes(category)) {
        return false;
      }
      if (platform !== 'all' && g.platform !== platform) {
        return false;
      }
      if (exactTag) return g.tags.some((tag) => normSearch(tag) === exactTag);
      if (tokens.length > 0) {
        const haystack = normSearch([g.name, g.admin, g.platform, g.qqNumber, g.desc, g.tags.join(' '), g.keywords || ''].join(' '));
        return tokens.every((tk) => haystack.includes(tk));
      }
      return true;
    });

    if (state.sort === 'newest') {
      const originalIndex = new Map(groups.map((g, idx) => [g.id, idx]));
      filtered.sort((a, b) => {
        if (a.addedAt !== b.addedAt) {
          return a.addedAt < b.addedAt ? 1 : -1;
        }
        return originalIndex.get(b.id) - originalIndex.get(a.id);
      });
    } else {
      filtered.sort((a, b) => state.randomOrder.get(a.id) - state.randomOrder.get(b.id));
    }

    return filtered;
  }

  function applyTagFilter(rawTag, { fromModal = false } = {}) {
    const isSame = selectedTag() === normSearch(rawTag);
    state.query = isSame ? '' : '#' + zh(rawTag);
    if (!isSame && state.category !== 'all') {
      state.category = 'all';
      syncPressedButtons(els.categoryChips, 'category', 'all');
    }
    els.searchInput.value = state.query;
    els.searchClear.hidden = state.query.length === 0;

    if (fromModal) closeAllModals({ restoreFocus: false });
    els.main.focus({ preventScroll: true });
    transitionDirectory();
  }

  function createTagButton(tagText, onSelect) {
    const tag = document.createElement('button');
    tag.type = 'button';
    const active = selectedTag() === normSearch(tagText);
    tag.className = `card-tag card-tag-btn${active ? ' is-active' : ''}`;
    tag.dataset.tag = tagText;
    tag.setAttribute('aria-pressed', String(active));
    const displayTag = zh(tagText);
    tag.setAttribute('aria-label', zh(active ? `取消筛选标签 ${displayTag}` : `按标签 #${displayTag} 筛选群聊`));

    const inner = document.createElement('span');
    inner.className = 'unskew';
    inner.textContent = `#${displayTag}`;
    tag.appendChild(inner);

    tag.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(tagText);
    });
    return tag;
  }

  function renderDirectory(animateCards = true) {
    const list = getFilteredGroups();
    els.resultReadout.textContent = zh(`显示 ${list.length} / ${groups.length} 个群`);
    if (els.filterToggle) {
      const count = Number(state.category !== 'all') + Number(state.platform !== 'all') + Number(state.sort !== 'random');
      els.filterToggle.textContent = zh(count ? `筛选 (${count})` : '筛选');
    }

    const criteria = [];
    if (state.category !== 'all') criteria.push(categories.find((c) => c.id === state.category).label);
    if (state.platform !== 'all') criteria.push(state.platform);
    if (state.sort === 'newest') criteria.push('最新收录');
    els.filterSummary.hidden = !criteria.length && !state.query.trim();
    els.filterDescription.textContent = zh([...criteria, `${list.length} 个群`].join(' · '));

    if (list.length === 0) {
      const restricted = state.category !== 'all' || state.platform !== 'all';
      const matches = restricted && state.query.trim()
        ? getFilteredGroups({ category: 'all', platform: 'all' }).length : 0;
      els.emptyHint.hidden = matches > 0;
      els.resetFiltersBtn.hidden = matches > 0;
      els.broaderHint.hidden = !matches;
      els.broadenBtn.hidden = !matches;
      els.broaderHint.textContent = zh(`不限圈层和平台时，有 ${matches} 个群符合搜索条件。`);
      els.cardGrid.innerHTML = '';
      els.cardGrid.hidden = true;
      els.emptyState.hidden = false;
      return;
    }

    els.emptyState.hidden = true;
    els.cardGrid.hidden = false;

    const frag = document.createDocumentFragment();
    list.forEach((group, idx) => {
      const card = document.createElement('article');
      card.className = `intel-card${group.isNew ? ' is-new' : ''}${animateCards ? '' : ' no-enter-anim'}`;
      card.dataset.groupId = group.id;
      card.style.setProperty('--card-transition-name', `group-card-${group.id}`);
      if (animateCards) {
        card.style.animationDelay = `${Math.min(idx * 25, 220)}ms`;
      }

      // Top Catalog Obi Strip
      const obi = document.createElement('div');
      obi.className = 'card-obi';

      const platformTag = document.createElement('span');
      platformTag.className = `obi-platform ${group.platform === 'QQ群' ? 'qq' : 'wechat'}`;
      platformTag.appendChild(platformIcon(group.platform));
      const pLabel = document.createElement('span');
      pLabel.textContent = zh(group.platform);
      platformTag.appendChild(pLabel);

      const obiRight = document.createElement('div');
      obiRight.className = 'obi-right';

      if (group.isNew) {
        const newStamp = document.createElement('span');
        newStamp.className = 'obi-new';
        newStamp.textContent = 'NEW!';
        obiRight.appendChild(newStamp);
      }

      const noSpan = document.createElement('span');
      noSpan.className = 'obi-no';
      noSpan.textContent = `NO.${group.no}`;
      obiRight.appendChild(noSpan);

      obi.appendChild(platformTag);
      obi.appendChild(obiRight);

      // Unobstructed 16:9 Artwork Cover
      const cover = document.createElement('div');
      cover.className = 'card-cover';

      if (group.banner) {
        const img = document.createElement('img');
        img.src = group.banner;
        img.alt = zh(`${group.name} 封面`);
        img.loading = idx < 6 ? 'eager' : 'lazy';
        if (group.bannerPos) {
          img.style.objectPosition = group.bannerPos;
        }
        img.addEventListener('error', () => {
          img.remove();
          cover.appendChild(buildZineCover(group));
        });
        cover.appendChild(img);
      } else {
        cover.appendChild(buildZineCover(group));
      }

      // Body
      const body = document.createElement('div');
      body.className = 'card-body';

      const title = document.createElement('h3');
      title.className = 'card-title';
      title.textContent = zh(group.name);

      const tagsWrap = document.createElement('div');
      tagsWrap.className = 'card-tags';
      const visibleTags = group.tags.slice(0, 3);
      visibleTags.forEach((tagText) => {
        tagsWrap.appendChild(createTagButton(tagText, (t) => applyTagFilter(t, { fromModal: false })));
      });
      if (group.tags.length > 3) {
        const more = document.createElement('span');
        more.className = 'card-tag card-tag-more';
        const inner = document.createElement('span');
        inner.className = 'unskew';
        inner.textContent = `+${group.tags.length - 3}`;
        more.appendChild(inner);
        tagsWrap.appendChild(more);
      }

      const desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = zh(group.desc.replace(/\n+/g, ' '));

      body.appendChild(title);
      body.appendChild(tagsWrap);
      body.appendChild(desc);

      // Footer
      const footer = document.createElement('div');
      footer.className = 'card-footer';

      const adminWrap = document.createElement('div');
      adminWrap.className = 'card-admin';
      const adminLabel = document.createElement('span');
      adminLabel.className = 'card-admin-label';
      adminLabel.textContent = 'ADMIN';
      const adminName = document.createElement('span');
      adminName.className = 'card-admin-name';
      adminName.textContent = zh(group.admin);
      adminWrap.appendChild(adminLabel);
      adminWrap.appendChild(adminName);

      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'card-cta';
      cta.setAttribute('aria-label', zh(`查看「${group.name}」详情并扫码进群`));

      const ctaInner = document.createElement('span');
      ctaInner.className = 'unskew';
      ctaInner.appendChild(qrSvgIcon());
      const ctaSpan = document.createElement('span');
      ctaSpan.textContent = zh('扫码进群');
      ctaInner.appendChild(ctaSpan);
      cta.appendChild(ctaInner);

      card.addEventListener('click', () => {
        openDetailModal(group.id, true, cta);
      });

      footer.appendChild(adminWrap);
      footer.appendChild(cta);

      card.appendChild(obi);
      card.appendChild(cover);
      card.appendChild(body);
      card.appendChild(footer);
      frag.appendChild(card);
    });

    els.cardGrid.innerHTML = '';
    els.cardGrid.appendChild(frag);
  }

  // ===== Modal Helpers =====
  function getOpenModal() {
    return modalOverlays.find((overlay) => !overlay.hidden);
  }

  function syncModalState() {
    const isOpen = Boolean(getOpenModal());
    document.documentElement.classList.toggle('has-open-modal', isOpen);
    backgroundControls.forEach((el) => { el.inert = isOpen; });
  }

  function showModal(overlay, closeButton, triggerEl) {
    state.lastFocusedEl = triggerEl || state.lastFocusedEl || document.activeElement;
    overlay.hidden = false;
    overlay.querySelector('.modal-scroll').scrollTop = 0;
    syncModalState();
    closeButton.focus({ preventScroll: true });
  }

  function restoreModalFocus() {
    const trigger = state.lastFocusedEl;
    state.lastFocusedEl = null;
    if (trigger !== document.body && trigger?.getClientRects().length) {
      trigger.focus({ preventScroll: true });
    } else {
      els.searchInput.focus();
    }
  }

  function keepTabInModal(event, overlay) {
    const controls = [...overlay.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]')]
      .filter((element) => element.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!overlay.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }

  const qrLoadTokens = { detail: 0, official: 0 };

  function loadQrIntoFrame(frameEl, imgId, src, alt, slotKey, size) {
    if (!frameEl) return;
    const token = ++qrLoadTokens[slotKey];

    frameEl.classList.remove('is-error');
    frameEl.classList.add('is-loading');
    frameEl.setAttribute('aria-busy', 'true');

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'qr-retry';
    retry.textContent = zh('图片加载失败，点击重试');
    retry.hidden = true;
    retry.onclick = () => {
      frameEl.focus({ preventScroll: true });
      const retryUrl = new URL(src, document.baseURI);
      retryUrl.searchParams.set('retry', Date.now());
      loadQrIntoFrame(frameEl, imgId, retryUrl.href, alt, slotKey, size);
    };

    const freshImg = document.createElement('img');
    freshImg.id = imgId;
    freshImg.alt = alt;
    freshImg.decoding = 'async';
    if (size) {
      [freshImg.width, freshImg.height] = size;
    }

    const finish = (failed) => {
      if (qrLoadTokens[slotKey] !== token) return;
      frameEl.classList.remove('is-loading');
      frameEl.classList.toggle('is-error', failed);
      frameEl.removeAttribute('aria-busy');
      retry.hidden = !failed;
      if (failed && document.activeElement === frameEl) retry.focus({ preventScroll: true });
    };
    freshImg.onload = () => finish(false);
    freshImg.onerror = () => finish(true);

    frameEl.replaceChildren(freshImg, retry);
    freshImg.src = src;

    if (freshImg.complete && freshImg.naturalWidth > 0) {
      finish(false);
    }
  }

  function hideAllModals(clearGroupHash = false) {
    if (clearGroupHash && state.activeGroupId && window.location.hash.startsWith('#group=')) {
      replaceGroupHash('');
    }
    els.circleCutin.hidden = true;
    cancelDetailSlide();
    qrLoadTokens.detail += 1;
    qrLoadTokens.official += 1;
    modalOverlays.forEach((overlay) => { overlay.hidden = true; });
    els.detailOverlay.classList.remove('no-enter-anim');
    state.activeGroupId = null;
    syncPageTitle();
  }

  function replaceGroupHash(hash) {
    if (window.location.hash === hash) return;
    try {
      const url = hash || window.location.pathname + window.location.search;
      history.replaceState(history.state, '', url);
    } catch (_) {
      window.location.hash = hash;
    }
  }

  function getCardCoverForMorph(groupId) {
    // The mobile layout puts the cover after the QR and description, below the fold.
    if (window.matchMedia('(max-width: 720px)').matches || els.cardGrid.hidden || !canUseViewTransition()) {
      return null;
    }
    const cover = els.cardGrid.querySelector(`[data-group-id="${CSS.escape(groupId)}"] .card-cover`);
    if (!cover) return null;
    const rect = cover.getBoundingClientRect();
    const hudBottom = els.categoryChips.closest('.hud-nav').getBoundingClientRect().bottom;
    return rect.top >= Math.max(0, hudBottom) && rect.bottom <= window.innerHeight ? cover : null;
  }

  function morphDetailCover(fromCover, toCover, update, opensDetail = false) {
    runViewTransition(update, {
      opensDetail,
      prepare() {
        fromCover.style.viewTransitionName = 'active-group-cover';
      },
      afterUpdate() {
        fromCover.style.viewTransitionName = '';
        toCover.style.viewTransitionName = 'active-group-cover';
      },
      cleanup() {
        fromCover.style.viewTransitionName = '';
        toCover.style.viewTransitionName = '';
      }
    });
  }

  function closeAllModals({ fromHash = false, restoreFocus = true } = {}) {
    const interrupted = cancelViewTransition();
    if (!getOpenModal()) return;

    const closingHash = window.location.hash;
    const shouldClearHash = !fromHash && state.activeGroupId && closingHash.startsWith('#group=');
    const dismiss = () => {
      hideAllModals();
      if (shouldClearHash && window.location.hash === closingHash) replaceGroupHash('');
      syncModalState();
      if (restoreFocus) {
        restoreModalFocus();
      } else {
        state.lastFocusedEl = null;
      }
    };

    const cardCover = !fromHash && !interrupted && restoreFocus && state.activeGroupId
      ? getCardCoverForMorph(state.activeGroupId)
      : null;
    if (cardCover) {
      const detailRect = els.detailCoverWrap.getBoundingClientRect();
      const scrollRect = els.detailCoverWrap.parentElement.getBoundingClientRect();
      if (detailRect.top >= scrollRect.top && detailRect.bottom <= scrollRect.bottom) {
        morphDetailCover(els.detailCoverWrap, cardCover, dismiss);
        return;
      }
    }
    dismiss();
  }

  // ===== Group Detail + QR Modal =====
  function syncDetailNavBar(groupId) {
    if (!els.detailNavBar) return;
    const navIds = state.detailNavIds;
    const idx = navIds.indexOf(groupId);
    if (navIds.length <= 1 || idx === -1) {
      els.detailNavBar.hidden = true;
      return;
    }
    els.detailNavBar.hidden = false;
    const total = navIds.length;
    els.detailNavPos.textContent = `${idx + 1} / ${total}`;

    const prevGroup = groups.find((g) => g.id === navIds[(idx - 1 + total) % total]);
    const nextGroup = groups.find((g) => g.id === navIds[(idx + 1) % total]);
    if (els.detailPrevBtn && prevGroup) {
      els.detailPrevBtn.setAttribute('aria-label', zh(`查看上一个群：${prevGroup.name}`));
      els.detailPrevBtn.setAttribute('title', `${zh('上一个群')}：${zh(prevGroup.name)} (←)`);
    }
    if (els.detailNextBtn && nextGroup) {
      els.detailNextBtn.setAttribute('aria-label', zh(`查看下一个群：${nextGroup.name}`));
      els.detailNextBtn.setAttribute('title', `${zh('下一个群')}：${zh(nextGroup.name)} (→)`);
    }
  }

  function renderDetailContent(group) {
    // Cover
    els.detailCoverWrap.innerHTML = '';
    if (group.banner) {
      const img = document.createElement('img');
      img.src = group.banner;
      img.alt = zh(`${group.name} 头图`);
      img.addEventListener('error', () => {
        if (img.parentElement === els.detailCoverWrap) {
          img.replaceWith(buildZineCover(group));
        }
      });
      els.detailCoverWrap.appendChild(img);
    } else {
      els.detailCoverWrap.appendChild(buildZineCover(group));
    }

    // Badges
    els.detailBadges.innerHTML = '';
    const pPill = document.createElement('span');
    pPill.className = `detail-platform-pill ${group.platform === 'QQ群' ? 'qq' : 'wechat'}`;
    const pInner = document.createElement('span');
    pInner.className = 'unskew';
    pInner.appendChild(platformIcon(group.platform));
    const pText = document.createElement('span');
    pText.textContent = zh(group.platform);
    pInner.appendChild(pText);
    pPill.appendChild(pInner);
    els.detailBadges.appendChild(pPill);

    const noPill = document.createElement('span');
    noPill.className = 'detail-no-pill';
    noPill.textContent = `NO.${group.no}`;
    els.detailBadges.appendChild(noPill);

    if (group.isNew) {
      const newPill = document.createElement('span');
      newPill.className = 'detail-new-pill';
      newPill.textContent = 'NEW!';
      els.detailBadges.appendChild(newPill);
    }

    // Title & Clickable Tags
    els.detailTitle.textContent = zh(group.name);
    els.detailTags.innerHTML = '';
    group.tags.forEach((t) => {
      els.detailTags.appendChild(createTagButton(t, (tag) => applyTagFilter(tag, { fromModal: true })));
    });

    // Full Description & Meta
    els.detailDesc.textContent = zh(group.desc);
    els.detailMeta.innerHTML = '';
    const adminMeta = document.createElement('span');
    adminMeta.append(document.createTextNode(zh('群主：')));
    const adminStrong = document.createElement('strong');
    adminStrong.textContent = zh(group.admin);
    adminMeta.appendChild(adminStrong);

    const dateMeta = document.createElement('span');
    dateMeta.textContent = zh(`收录日期：${group.addedAt}`);

    els.detailMeta.appendChild(adminMeta);
    els.detailMeta.appendChild(dateMeta);

    if (els.detailRecapCard) {
      const recap = group.recap;
      if (recap?.url) {
        els.detailRecapCard.hidden = false;
        els.detailRecapCard.innerHTML = '';

        const head = document.createElement('div');
        head.className = 'detail-recap-head';
        const kicker = document.createElement('span');
        kicker.className = 'detail-recap-kicker';
        kicker.textContent = recap.kicker || '2026 GROUP RECAP';
        head.appendChild(kicker);
        if (recap.badge) {
          const badge = document.createElement('span');
          badge.className = 'detail-recap-badge';
          badge.textContent = recap.badge;
          head.appendChild(badge);
        }

        const title = document.createElement('div');
        title.className = 'detail-recap-title';
        title.textContent = zh(recap.title);

        const summary = document.createElement('p');
        summary.className = 'detail-recap-summary';
        summary.textContent = zh(recap.summary || '');

        const link = document.createElement('a');
        link.className = 'skew-btn skew-btn-yellow detail-recap-cta';
        link.href = recap.url;
        const inner = document.createElement('span');
        inner.className = 'unskew';
        inner.textContent = zh(recap.cta || '查看年度报告 →');
        link.appendChild(inner);

        els.detailRecapCard.appendChild(head);
        els.detailRecapCard.appendChild(title);
        if (recap.summary) els.detailRecapCard.appendChild(summary);
        els.detailRecapCard.appendChild(link);
      } else {
        els.detailRecapCard.hidden = true;
        els.detailRecapCard.innerHTML = '';
      }
    }

    const hasQqNumber = group.platform === 'QQ群' && Boolean(group.qqNumber);
    if (hasQqNumber) {
      const qqMeta = document.createElement('span');
      qqMeta.append(document.createTextNode(zh('QQ 群号：')));
      const qqStrong = document.createElement('strong');
      qqStrong.textContent = group.qqNumber;
      qqMeta.appendChild(qqStrong);
      els.detailMeta.appendChild(qqMeta);
    }

    if (els.detailCopyQqBtn) {
      els.detailCopyQqBtn.hidden = !hasQqNumber;
      if (hasQqNumber) {
        els.detailCopyQqLabel.textContent = zh(`复制群号 ${group.qqNumber}`);
        els.detailCopyQqBtn.onclick = () => copyText(
          group.qqNumber,
          zh(`已复制 QQ 群号：${group.qqNumber}`),
          zh('复制失败，请手动复制群号')
        );
      } else {
        els.detailCopyQqBtn.onclick = null;
      }
    }

    // QR Image & Actions
    loadQrIntoFrame(els.detailQrFrame, 'detailQrImg', group.qr, zh(`${group.name} 入群二维码`), 'detail', group.qrSize);
    if (group.platform === 'QQ群') {
      els.detailQrTip.textContent = isWeChatBrowser
        ? zh('微信内请长按保存上方二维码后，用手机 QQ 扫一扫或直接复制群号加入')
        : hasQqNumber
          ? zh('使用手机 QQ 扫一扫上方二维码，或直接点击下方按钮复制群号加入')
          : zh('使用手机 QQ 扫一扫上方二维码入群（移动端可保存图片后扫码）');
    } else {
      els.detailQrTip.textContent = isWeChatBrowser
        ? zh('微信内直接长按上方群主二维码即可识别添加入群')
        : zh('微信扫一扫上方群主二维码添加入群（手机端可直接长按识别）');
    }

    els.detailDownloadBtn.onclick = () => downloadImage(group.qr, `${group.name}_QR`, els.detailQrFrame);
    els.detailCopyBtn.onclick = () => copyShareLink(group.id);

    syncDetailNavBar(group.id);
  }

  function cancelDetailSlide() {
    detailSlide?.cancel();
    detailSlide = null;
  }

  function stepDetailModal(delta) {
    if (els.detailOverlay.hidden || !state.activeGroupId) return;
    if (state.detailNavIds.length <= 1) return;
    const idx = state.detailNavIds.indexOf(state.activeGroupId);
    if (idx === -1) return;
    const total = state.detailNavIds.length;
    const nextId = state.detailNavIds[(idx + delta + total) % total];
    const nextGroup = groups.find((g) => g.id === nextId);
    if (!nextGroup) return;

    state.activeGroupId = nextGroup.id;
    renderDetailContent(nextGroup);
    els.circleCutin.hidden = true;
    cancelDetailSlide();
    els.detailScroll.scrollTop = 0;
    if (coarsePointerQuery.matches && motionAllowed() && els.detailScroll.animate) {
      detailSlide = els.detailScroll.animate([
        { transform: `translateX(${delta * 36}px)`, opacity: 0.55 },
        { transform: 'translateX(0)', opacity: 1 }
      ], { duration: 230, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
    replaceGroupHash(`#group=${encodeURIComponent(nextGroup.id)}`);
    syncPageTitle();

    const cardCta = els.cardGrid.querySelector(`[data-group-id="${CSS.escape(nextGroup.id)}"] .card-cta`);
    if (cardCta) state.lastFocusedEl = cardCta;
  }

  function openDetailModal(groupId, updateUrlHash, triggerEl, useTransition = true) {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;
    const interrupted = cancelViewTransition();

    const filteredIds = getFilteredGroups().map((g) => g.id);
    state.detailNavIds = filteredIds.includes(group.id) ? filteredIds : groups.map((g) => g.id);

    const populateDetail = (isMorphing = false) => {
      hideAllModals();
      state.activeGroupId = group.id;
      renderDetailContent(group);

      els.detailOverlay.classList.toggle('no-enter-anim', isMorphing);
      if (triggerEl && motionAllowed()) {
        els.cutinNumber.textContent = group.no;
        els.circleCutin.hidden = false;
      }
      showModal(els.detailOverlay, els.detailClose, triggerEl);
      syncPageTitle();

      if (updateUrlHash) {
        replaceGroupHash(`#group=${encodeURIComponent(group.id)}`);
      }
    };

    const sourceCover = useTransition && !interrupted && !getOpenModal() ? getCardCoverForMorph(groupId) : null;
    if (sourceCover) {
      morphDetailCover(sourceCover, els.detailCoverWrap, populateDetail, true);
    } else {
      populateDetail();
    }
  }

  // ===== Official Admin Modal =====
  function renderOfficialTabs() {
    els.officialTabs.innerHTML = '';
    officialAdmins.forEach((admin) => {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'official-tab';
      tab.dataset.adminId = admin.id;

      const img = document.createElement('img');
      img.src = admin.avatar;
      img.alt = '';
      img.width = 30;
      img.height = 30;

      const span = document.createElement('span');
      span.textContent = admin.name;

      tab.appendChild(img);
      tab.appendChild(span);

      tab.addEventListener('click', () => {
        if (!state.posterView && state.activeAdminId === admin.id) return;
        state.activeAdminId = admin.id;
        state.posterView = false;
        syncOfficialModalContent();
      });

      els.officialTabs.appendChild(tab);
    });
  }

  function syncOfficialModalContent() {
    syncPressedButtons(els.officialTabs, 'adminId', state.posterView ? null : state.activeAdminId);
    const admin = officialAdmins.find((a) => a.id === state.activeAdminId) || officialAdmins[0];

    if (state.posterView) {
      els.officialQrBox.classList.add('poster-view');
      loadQrIntoFrame(els.officialQrFrame, 'officialQrImg', site.posterThumb, zh('ACAHKU 微信总群招新完整海报'), 'official', site.posterSize);
      els.officialAdminHandle.innerHTML = `${zh('完整招新海报 · 如在手机端长按不便，可选择上方群管切回')}<strong>${zh('单人二维码')}</strong>`;
      els.officialPosterToggleLabel.textContent = zh('切回单人二维码');
      els.officialDownloadBtn.onclick = () => downloadImage(site.posterFull, 'ACAHKU_微信群招新海报', els.officialQrFrame);
    } else {
      els.officialQrBox.classList.remove('poster-view');
      loadQrIntoFrame(els.officialQrFrame, 'officialQrImg', admin.qr, zh(`群管 ${admin.name} 的微信二维码`), 'official', admin.qrSize);
      els.officialAdminHandle.innerHTML = '';
      const prefix = document.createTextNode(zh(`群管 ${admin.name} · 微信名：`));
      const handleStrong = document.createElement('strong');
      handleStrong.textContent = admin.handle;
      els.officialAdminHandle.appendChild(prefix);
      els.officialAdminHandle.appendChild(handleStrong);
      els.officialPosterToggleLabel.textContent = zh('查看原版海报');
      els.officialDownloadBtn.onclick = () => downloadImage(admin.qr, `ACAHKU_${admin.name}_QR`, els.officialQrFrame);
    }
  }

  function syncOfficialMode() {
    const mode = state.recapIndex ? state.officialMode : 'join';
    if (els.officialJoinPane) els.officialJoinPane.hidden = mode !== 'join';
    if (els.officialRecapPane) els.officialRecapPane.hidden = mode !== 'recap';
    if (els.officialModeTabs) {
      els.officialModeTabs.querySelectorAll('[data-official-mode]').forEach((tab) => {
        const active = tab.dataset.officialMode === mode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
      });
    }
  }

  function openOfficialModal(adminId, showPoster, triggerEl, initialMode = 'join') {
    cancelViewTransition();
    hideAllModals(true);
    state.activeAdminId = adminId || officialAdmins[0].id;
    state.posterView = Boolean(showPoster);
    state.officialMode = initialMode === 'recap' && state.recapIndex ? 'recap' : 'join';

    syncOfficialModalContent();
    syncOfficialMode();
    showModal(els.officialOverlay, els.officialClose, triggerEl);
  }

  function renderRecapIntegrations() {
    const info = state.recapIndex;
    if (!info) return;
    const ov = info.overview;
    const peak = ov.peak_day;
    const peakParts = String(peak.date || '').split('.');
    const peakShort = peakParts.length === 3 ? `${Number(peakParts[1])} 月 ${Number(peakParts[2])} 日` : peak.date;
    const byG1 = ov.by_group?.find((g) => g.key === 'group1');
    const byG2 = ov.by_group?.find((g) => g.key === 'group2');

    // Ticker highlight injection
    const tickerText = zh(`RECAP // 2026 微信一群+二群共聊 ${ov.total_messages.toLocaleString('zh-CN')} 条消息 · 最热一天 ${peakShort} ${peak.messages.toLocaleString('zh-CN')} 条`);
    document.querySelectorAll('.ticker-group').forEach((grp) => {
      let span = grp.querySelector('.ticker-recap-highlight');
      let sep = grp.querySelector('.ticker-recap-sep');
      if (!span) {
        span = document.createElement('span');
        span.className = 'ticker-recap-highlight';
        sep = document.createElement('span');
        sep.className = 'ticker-sep ticker-recap-sep';
        sep.textContent = '//';
        grp.appendChild(span);
        grp.appendChild(sep);
      }
      span.textContent = tickerText;
    });

    // Official modal recap tab pane
    if (els.officialRecapPane) {
      const renderWords = (list) => (list || []).slice(0, 3)
        .map((w) => `<span class="recap-word-chip">#${zh(w.word)} ${w.count}</span>`).join('');
      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      els.officialRecapPane.innerHTML = `
        <div class="recap-summary-kpis">
          <div class="recap-summary-kpi"><span>${esc(zh('双群消息总数'))}</span><strong>${ov.total_messages.toLocaleString('zh-CN')}</strong></div>
          <div class="recap-summary-kpi"><span>${esc(zh('发言群友'))}</span><strong>${ov.unique_active_members.toLocaleString('zh-CN')}</strong></div>
          <div class="recap-summary-kpi"><span>${esc(zh('活跃天数'))}</span><strong>${ov.active_days}</strong></div>
          <div class="recap-summary-kpi"><span>${esc(zh(`最热一天 (${peak.date})`))}</span><strong>${peak.messages.toLocaleString('zh-CN')}</strong></div>
        </div>
        <div class="recap-summary-groups">
          <div class="recap-group-box">
            <div class="recap-group-head">
              <span>${esc(zh('微信一群 Top 3 热词'))}</span>
              <span>${byG1 ? `${byG1.messages.toLocaleString('zh-CN')} ${esc(zh('条'))}` : ''}</span>
            </div>
            <div class="recap-group-words">${renderWords(info.keywords?.group1)}</div>
          </div>
          <div class="recap-group-box is-g2">
            <div class="recap-group-head">
              <span>${esc(zh('微信二群 Top 3 热词'))}</span>
              <span>${byG2 ? `${byG2.messages.toLocaleString('zh-CN')} ${esc(zh('条'))}` : ''}</span>
            </div>
            <div class="recap-group-words">${renderWords(info.keywords?.group2)}</div>
          </div>
        </div>
        <div class="recap-pane-actions">
          <a href="./recap/?tab=group1" class="skew-btn skew-btn-yellow"><span class="unskew">${esc(zh('查看一群年报 →'))}</span></a>
          <a href="./recap/?tab=group2" class="skew-btn skew-btn-cobalt"><span class="unskew">${esc(zh('查看二群年报 →'))}</span></a>
        </div>
      `;
    }
  }

  function announceRecap(entry) {
    const dialog = document.getElementById('recapAnnouncement');
    const navButton = document.getElementById('hudRecapBtn');
    if (!dialog?.showModal || !navButton || location.hash || getOpenModal()) return;
    const key = 'acahku_recap_seen_2026';
    try { if (localStorage.getItem(key)) return; } catch {}
    const link = dialog.querySelector('a');
    const remember = () => {
      try { localStorage.setItem(key, '1'); } catch {}
    };
    function dismiss() {
      if (!dialog.open) return;
      const start = link.getBoundingClientRect();
      remember();
      dialog.close();
      const target = navButton.getClientRects().length ? navButton : els.heroRecapSticker;
      if (!target) return;
      let end = target.getBoundingClientRect();
      if (end.top < 0 || end.bottom > innerHeight || end.left < 0 || end.right > innerWidth) {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        end = target.getBoundingClientRect();
      }
      target.focus({ preventScroll: true });
      if (!motionAllowed() || !target.animate || !end.width) return;
      // Animate a copy of the navigation button from the dialog's last position.
      const dx = start.left + start.width / 2 - end.left - end.width / 2;
      const dy = start.top + start.height / 2 - end.top - end.height / 2;
      const base = getComputedStyle(target).transform;
      const skew = base === 'none' ? '' : base;
      const flight = target.cloneNode(true);
      flight.removeAttribute('id');
      flight.removeAttribute('href');
      flight.tabIndex = -1;
      flight.setAttribute('aria-hidden', 'true');
      Object.assign(flight.style, {
        position: 'fixed', left: (end.left + (end.width - target.offsetWidth) / 2) + 'px', top: end.top + 'px',
        width: target.offsetWidth + 'px', height: target.offsetHeight + 'px',
        margin: '0', pointerEvents: 'none', zIndex: '2147483646',
        display: 'inline-flex', justifyContent: 'center', alignItems: 'center'
      });
      document.body.append(flight);
      target.style.opacity = '0';
      flight.animate([
        { transform: `translate(${dx}px,${dy}px) scale(${start.width / end.width}) ${skew}` },
        { transform: `translate(${dx * .4}px,${dy * .5 - 42}px) rotate(-6deg) ${skew}`, offset: .48 },
        { transform: base }
      ], { duration: 620, easing: 'cubic-bezier(.32,0,.18,1)' }).finished.finally(() => {
        flight.remove();
        target.style.removeProperty('opacity');
        target.animate([
          { offset: 0, filter: 'brightness(1)' },
          { offset: .32, filter: 'brightness(1.45)', boxShadow: '0 0 0 5px #ffd036, 0 0 28px 10px #ffd036' },
          { offset: 1, filter: 'brightness(1)' }
        ], { duration: 740, easing: 'ease-out' });
      });
    }
    document.getElementById('launchCount').textContent = entry.overview.total_messages.toLocaleString('en-US');
    link.addEventListener('click', remember);
    dialog.querySelectorAll('button').forEach(btn => btn.addEventListener('click', dismiss));
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('click', event => { if (event.target === dialog) dismiss(); });
    dialog.showModal();
  }

  async function initRecapIntegration() {
    try {
      const res = await fetch('recap/data/index.json', { cache: 'no-cache' });
      if (!res.ok) return;
      const raw = await res.json();
      const entry = Array.isArray(raw) ? raw[0] : raw;
      if (!entry?.overview?.total_messages) return;
      state.recapIndex = entry;
      if (els.heroRecapSticker) els.heroRecapSticker.hidden = false;
      if (els.officialModeTabs) els.officialModeTabs.hidden = false;
      renderRecapIntegrations();
      setTimeout(() => announceRecap(entry), motionAllowed() ? 1400 : 0);
    } catch (_) {
      // Silent graceful degradation when recap index is absent or offline
    }
  }

  // ===== Update Log Modal =====
  function openUpdateLogModal(triggerEl) {
    cancelViewTransition();
    hideAllModals(true);
    showModal(els.updateLogOverlay, els.updateLogClose, triggerEl);
  }

  function syncThemeToggleA11y() {
    if (!els.themeToggleBtn) return;
    const isDark = Boolean(window.ACA_THEME?.isDark?.());
    const label = zh(isDark ? '切换为浅色模式' : '切换为深色模式');
    els.themeToggleBtn.setAttribute('aria-pressed', String(isDark));
    els.themeToggleBtn.setAttribute('aria-label', label);
    els.themeToggleBtn.setAttribute('title', label);
  }

  // ===== Language Switch (Simplified <-> Traditional) =====
  function applyLanguage(lang, { persist = false, announce = false, animateCards = false } = {}) {
    cancelViewTransition();
    state.lang = lang === 'hant' ? 'hant' : 'hans';
    document.documentElement.lang = state.lang === 'hant' ? 'zh-Hant' : 'zh-CN';

    staticTextNodes.forEach(({ node, source }) => {
      node.nodeValue = zh(source);
    });
    staticAttrNodes.forEach(({ el, attr, source }) => {
      el.setAttribute(attr, zh(source));
    });
    document.querySelector('meta[name="description"]')?.setAttribute('content', zh(BASE_DESC));

    if (els.langToggleLabel) {
      els.langToggleLabel.textContent = state.lang === 'hant' ? '简' : '繁';
    }
    if (els.langToggleBtn) {
      els.langToggleBtn.setAttribute('aria-label', state.lang === 'hant' ? '切换为简体中文' : '切換為繁體中文');
      els.langToggleBtn.setAttribute('aria-pressed', String(state.lang === 'hant'));
    }
    syncThemeToggleA11y();

    renderHeroAndSiteInfo();
    renderOfficialStrip();
    renderOfficialTabs();
    renderCategoryChips();
    renderUpdateLogs();
    renderDirectory(animateCards);

    if (!els.officialOverlay.hidden) {
      syncOfficialModalContent();
      syncOfficialMode();
    }
    if (state.recapIndex) {
      renderRecapIntegrations();
    }
    if (!els.detailOverlay.hidden && state.activeGroupId) {
      const activeGroup = groups.find((g) => g.id === state.activeGroupId);
      if (activeGroup) renderDetailContent(activeGroup);
    }

    syncPageTitle();

    if (persist) {
      try {
        localStorage.setItem('acahku_lang', state.lang);
      } catch (_) {}
    }
    if (announce) {
      showToast(state.lang === 'hant' ? '已切換為繁體中文' : '已切换为简体中文');
    }
  }

  // ===== Event Bindings =====
  function filterPanelOpen() {
    return compactHudQuery.matches && els.filterToggle?.getAttribute('aria-expanded') === 'true';
  }

  function bindFilterPanel() {
    if (!els.filterToggle) return;
    els.filterToggle.addEventListener('click', () => {
      els.filterToggle.setAttribute('aria-expanded', String(!filterPanelOpen()));
    });
    els.searchInput.addEventListener('focus', () => {
      if (filterPanelOpen()) els.filterToggle.setAttribute('aria-expanded', 'false');
    });
    els.searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing && compactHudQuery.matches) {
        els.searchInput.blur();
      }
    });
    document.addEventListener('click', (event) => {
      if (filterPanelOpen() && event.target instanceof Element && !event.target.closest('.hud-nav')) {
        els.filterToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function bindCardPress() {
    let pressed = null;
    function release() {
      pressed?.classList.remove('is-pressed');
      pressed = null;
    }
    els.cardGrid.addEventListener('pointerdown', (event) => {
      release();
      if (!event.isPrimary || event.pointerType !== 'touch' || !motionAllowed()) return;
      if (event.target.closest('.card-tag-btn')) return;
      pressed = event.target.closest('.intel-card');
      pressed?.classList.add('is-pressed');
    });
    // The browser cancels the pointer when native scrolling or pinch zoom takes over.
    els.cardGrid.addEventListener('pointercancel', release);
    els.cardGrid.addEventListener('pointerup', release);
    els.cardGrid.addEventListener('lostpointercapture', release);
    onMotionInterrupted(release);
  }

  function bindEvents() {
    bindCardPress();
    bindFilterPanel();

    if (els.themeToggleBtn) {
      els.themeToggleBtn.addEventListener('click', () => {
        const next = window.ACA_THEME?.toggle('user');
        syncThemeToggleA11y();
        showToast(zh(next === 'dark' ? '已切换为深色模式' : '已切换为浅色模式'));
      });
    }
    window.addEventListener('acahku:themechange', syncThemeToggleA11y);

    if (els.langToggleBtn) {
      els.langToggleBtn.addEventListener('click', () => {
        applyLanguage(state.lang === 'hant' ? 'hans' : 'hant', { persist: true, announce: true });
      });
    }

    els.searchInput.addEventListener('input', () => {
      cancelViewTransition(false);
      alignDirectory();
      state.query = els.searchInput.value;
      els.searchClear.hidden = state.query.length === 0;
      renderDirectory(false);
    });

    els.searchClear.addEventListener('click', () => {
      state.query = '';
      els.searchInput.value = '';
      els.searchClear.hidden = true;
      transitionDirectory();
      els.searchInput.focus();
    });

    els.platformControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.hud-btn');
      if (!btn || state.platform === btn.dataset.platform) return;
      state.platform = btn.dataset.platform;
      syncPressedButtons(els.platformControl, 'platform', state.platform);
      transitionDirectory();
    });

    els.sortControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.hud-btn');
      if (!btn) return;
      const nextSort = btn.dataset.sort;
      if (nextSort !== 'random' && nextSort === state.sort) return;
      if (nextSort === 'random') {
        shuffleGroups();
        if (motionAllowed() && !isTouchActivation(e)) {
          els.sortRandomBtn.classList.remove('is-shuffling');
          void els.sortRandomBtn.offsetWidth;
          els.sortRandomBtn.classList.add('is-shuffling');
        }
      }
      state.sort = nextSort;
      syncPressedButtons(els.sortControl, 'sort', state.sort);
      transitionDirectory();
    });
    els.sortRandomBtn.addEventListener('animationend', (event) => {
      if (event.animationName === 'diceSpin') els.sortRandomBtn.classList.remove('is-shuffling');
    });

    els.categoryChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-tab');
      if (!chip || state.category === chip.dataset.category) return;
      state.category = chip.dataset.category;
      syncPressedButtons(els.categoryChips, 'category', state.category);
      transitionDirectory();
    });

    function resetFilters(event) {
      state.category = 'all';
      state.platform = 'all';
      const keepSearch = event.currentTarget === els.broadenBtn;
      if (!keepSearch) {
        state.sort = 'random';
        syncPressedButtons(els.sortControl, 'sort', state.sort);
        state.query = '';
        els.searchInput.value = '';
        els.searchClear.hidden = true;
      }
      syncPressedButtons(els.platformControl, 'platform', state.platform);
      syncPressedButtons(els.categoryChips, 'category', state.category);
      els.categoryChips.scrollLeft = 0;
      const target = keepSearch || isTouchActivation(event) ? els.hudNav : els.searchInput;
      target.focus({ preventScroll: true });
      transitionDirectory();
    }
    els.broadenBtn.addEventListener('click', resetFilters);
    els.resetFiltersBtn.addEventListener('click', resetFilters);
    els.clearFiltersBtn.addEventListener('click', resetFilters);

    els.emptyOfficialBtn.addEventListener('click', () => {
      openOfficialModal(officialAdmins[0].id, false, els.emptyOfficialBtn);
    });

    els.openPosterBtn.addEventListener('click', () => {
      openOfficialModal(officialAdmins[0].id, true, els.openPosterBtn);
    });

    if (els.submitNozomiBtn) {
      bindMascotQuip(els.submitNozomiBtn, 'nozomi');
      els.submitNozomiBtn.addEventListener('click', () => showMascotQuip(els.submitNozomiBtn, 'nozomi', 1800));
    }

    if (els.detailPrevBtn) {
      els.detailPrevBtn.addEventListener('click', () => stepDetailModal(-1));
    }
    if (els.detailNextBtn) {
      els.detailNextBtn.addEventListener('click', () => stepDetailModal(1));
    }

    els.circleCutin.addEventListener('animationend', (event) => {
      if (event.animationName === 'circleSweep') els.circleCutin.hidden = true;
    });
    onMotionInterrupted(() => {
      els.circleCutin.hidden = true;
      cancelDetailSlide();
    });
    const detailPanel = els.detailScroll;
    if (detailPanel) {
      let swipe = null;
      detailPanel.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || state.detailNavIds.length < 2 ||
            e.target.closest('button, a, .qr-frame') || window.visualViewport?.scale > 1) {
          swipe = null;
          return;
        }
        const t = e.touches[0];
        if (t.clientX < 28 || t.clientX > window.innerWidth - 28) {
          swipe = null;
          return;
        }
        swipe = { x: t.clientX, y: t.clientY, time: Date.now(), scrollTop: detailPanel.scrollTop };
      }, { passive: true });

      detailPanel.addEventListener('touchend', (e) => {
        if (!swipe || e.changedTouches.length !== 1 || Math.abs(detailPanel.scrollTop - swipe.scrollTop) > 5) {
          swipe = null;
          return;
        }
        const t = e.changedTouches[0];
        const dx = t.clientX - swipe.x;
        const dy = t.clientY - swipe.y;
        const dt = Date.now() - swipe.time;
        swipe = null;
        if (Math.abs(dx) >= 60 && Math.abs(dy) < 45 && Math.abs(dx) > Math.abs(dy) * 1.6 && dt < 600) {
          stepDetailModal(dx < 0 ? 1 : -1);
        }
      }, { passive: true });

      detailPanel.addEventListener('touchcancel', () => {
        swipe = null;
      }, { passive: true });
    }

    els.officialPosterToggle.addEventListener('click', () => {
      state.posterView = !state.posterView;
      syncOfficialModalContent();
    });

    if (els.heroRecapSticker) {
      els.heroRecapSticker.addEventListener('click', (e) => {
        e.stopPropagation();
        openOfficialModal(officialAdmins[0].id, false, els.heroRecapSticker, 'recap');
      });
    }

    if (els.officialModeTabs) {
      els.officialModeTabs.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-official-mode]');
        if (!tab || state.officialMode === tab.dataset.officialMode) return;
        state.officialMode = tab.dataset.officialMode;
        syncOfficialMode();
      });
    }

    els.updateLogTrigger.addEventListener('click', () => openUpdateLogModal(els.updateLogTrigger));
    els.footerUpdateTrigger.addEventListener('click', () => openUpdateLogModal(els.footerUpdateTrigger));

    [els.detailClose, els.officialClose, els.updateLogClose].forEach((button) => {
      button.addEventListener('click', () => closeAllModals());
    });

    modalOverlays.forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          closeAllModals();
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      const modal = getOpenModal();
      if (e.key === 'Escape' && (modal || activeViewTransition?.opensDetail)) {
        e.preventDefault();
        closeAllModals();
      } else if (e.key === 'Tab' && modal) {
        keepTabInModal(e, modal);
      } else if (
        !els.detailOverlay.hidden &&
        !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        stepDetailModal(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === 'Escape' && filterPanelOpen() && document.activeElement?.closest('.hud-nav')) {
        e.preventDefault();
        els.filterToggle.setAttribute('aria-expanded', 'false');
        els.filterToggle.focus();
      }
    });

    window.addEventListener('hashchange', handleHashDeepLink);
  }

  function handleHashDeepLink() {
    const hash = window.location.hash;
    let id;
    if (hash.startsWith('#group=')) {
      try {
        id = decodeURIComponent(hash.slice(7));
      } catch (_) {
        // Malformed fragments should leave the directory usable.
      }
    }
    if (groups.some((group) => group.id === id)) {
      if (state.activeGroupId !== id) openDetailModal(id, false, null, false);
    } else if (!els.detailOverlay.hidden || activeViewTransition?.opensDetail) {
      closeAllModals({ fromHash: true });
    }
  }

  // ===== Comic Onomatopoeia Popups =====
  function spawnComicSfx(x, y, text, color) {
    if (!text || !motionAllowed()) return;
    const active = document.querySelectorAll('.comic-sfx');
    if (active.length >= 4) {
      active[0].remove();
    }

    const sfx = document.createElement('span');
    sfx.className = 'comic-sfx';
    sfx.setAttribute('aria-hidden', 'true');
    sfx.textContent = text;

    document.body.appendChild(sfx);
    const edge = Math.min(sfx.offsetWidth * 0.6 + 6, window.innerWidth / 2);
    const clampedX = Math.max(edge, Math.min(window.innerWidth - edge, x));
    const topEdge = Math.min(sfx.offsetHeight * 2 + 10, window.innerHeight / 2);
    const clampedY = Math.max(topEdge, Math.min(window.innerHeight - 24, y));
    const tilt = ((Math.random() - 0.5) * 18).toFixed(1);
    sfx.style.left = `${clampedX}px`;
    sfx.style.top = `${clampedY}px`;
    sfx.style.setProperty('--sfx-tilt', `${tilt}deg`);
    if (color) sfx.style.setProperty('--sfx-color', color);

    const cleanup = () => {
      clearTimeout(timer);
      sfx.remove();
    };
    const timer = setTimeout(cleanup, 700);
    sfx.addEventListener('animationend', cleanup, { once: true });
  }

  // ===== Chibi Confetti Click Burst =====
  function initChibiConfetti() {
    const canvas = document.createElement('canvas');
    canvas.className = 'chibi-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    function resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const spriteConfigs = [
      ...officialAdmins.map((admin) => ({ id: admin.id, src: admin.avatar })),
      { id: 'nozomi', src: 'assets/thumbs/mascot-nozomi-wota.webp' }
    ];

    const sprites = spriteConfigs.map((cfg) => {
      const img = new Image();
      const entry = { id: cfg.id, img, ready: false };
      img.onload = () => {
        entry.ready = img.naturalWidth > 0;
      };
      img.src = cfg.src;
      if (img.complete && img.naturalWidth > 0) {
        entry.ready = true;
      }
      return entry;
    });

    const accentColors = ['#E01A22', '#2D2AC2', '#FFD036'];
    const feverAccentColors = ['#FFC933', '#F3A6B8', '#4C46E5', '#E62020'];
    const particles = [];
    let rafId = null;
    let lastTime = 0;

    function pickSprite(preferredId) {
      const readyList = sprites.filter((s) => s.ready && s.img.complete && s.img.naturalWidth > 0);
      if (readyList.length === 0) return null;
      if (preferredId && Math.random() < 0.52) {
        const preferred = readyList.find((s) => s.id === preferredId);
        if (preferred) return preferred;
      }
      return readyList[Math.floor(Math.random() * readyList.length)];
    }

    function spawnChibiBurst(originX, originY, preferredId) {
      if (!motionAllowed()) return;

      const isFever = document.body.classList.contains('fever-mode');
      const chibiCount = isFever ? 13 : 10;
      const accentCount = isFever ? 10 : 7;
      const palette = isFever ? feverAccentColors : accentColors;

      const maxParticles = 150;
      const batchSize = chibiCount + accentCount;
      if (particles.length + batchSize > maxParticles) {
        particles.splice(0, particles.length + batchSize - maxParticles);
      }

      // 10 tiny chibis popping up like confetti (13 in Fever mode)
      for (let i = 0; i < chibiCount; i++) {
        const sprite = pickSprite(preferredId);
        if (!sprite) continue;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.65;
        const speed = 6.5 + Math.random() * 6.0;
        const sizeH = 26 + Math.random() * 14;
        const aspect = sprite.img.naturalWidth / sprite.img.naturalHeight;

        particles.push({
          type: 'chibi',
          img: sprite.img,
          w: sizeH * aspect,
          h: sizeH,
          x: originX + (Math.random() - 0.5) * 16,
          y: originY + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: (Math.random() - 0.5) * 0.5,
          vr: (Math.random() - 0.5) * 0.14,
          flutterAmp: 0.35 + Math.random() * 0.7,
          flutterSpeed: 0.08 + Math.random() * 0.08,
          phase: Math.random() * Math.PI * 2,
          age: 0,
          maxAge: 95 + Math.random() * 45
        });
      }

      // 7 crisp anime sparkle & ribbon accents (10 in Fever mode)
      for (let i = 0; i < accentCount; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
        const speed = 6.0 + Math.random() * 7.5;
        particles.push({
          type: Math.random() < 0.45 ? 'sparkle' : 'ribbon',
          color: palette[Math.floor(Math.random() * palette.length)],
          size: 6 + Math.random() * 4.5,
          x: originX + (Math.random() - 0.5) * 14,
          y: originY + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.22,
          flutterAmp: 0.4 + Math.random() * 0.85,
          flutterSpeed: 0.1 + Math.random() * 0.09,
          phase: Math.random() * Math.PI * 2,
          age: 0,
          maxAge: 70 + Math.random() * 35
        });
      }

      if (rafId === null) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    triggerConfettiBurst = spawnChibiBurst;
    onMotionInterrupted(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      particles.length = 0;
      ctx.clearRect(0, 0, viewW, viewH);
    });

    function drawSparkle(size, color) {
      ctx.beginPath();
      const inner = size * 0.3;
      ctx.moveTo(0, -size);
      ctx.lineTo(inner, -inner);
      ctx.lineTo(size, 0);
      ctx.lineTo(inner, inner);
      ctx.lineTo(0, size);
      ctx.lineTo(-inner, inner);
      ctx.lineTo(-size, 0);
      ctx.lineTo(-inner, -inner);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#111114';
      ctx.stroke();
    }

    function drawRibbon(size, color) {
      const w = size * 1.3;
      const h = size * 0.58;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5 + 2, -h * 0.5);
      ctx.lineTo(w * 0.5, -h * 0.5);
      ctx.lineTo(w * 0.5 - 2, h * 0.5);
      ctx.lineTo(-w * 0.5, h * 0.5);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#111114';
      ctx.stroke();
    }

    function tick(now) {
      const dt = Math.min((now - lastTime) / 16.6667, 2.5);
      lastTime = now;

      ctx.clearRect(0, 0, viewW, viewH);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.vy += 0.36 * dt;
        p.vx *= Math.pow(0.985, dt);
        p.x += (p.vx + Math.sin(p.age * p.flutterSpeed + p.phase) * p.flutterAmp) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;

        if (p.age >= p.maxAge || p.y > viewH + 60) {
          particles.splice(i, 1);
          continue;
        }

        let scale = 1;
        if (p.age < 6) {
          scale = 0.35 + (p.age / 6) * 0.75;
        } else if (p.age < 10) {
          scale = 1.1 - ((p.age - 6) / 4) * 0.1;
        }

        const remaining = p.maxAge - p.age;
        const alpha = remaining < 20 ? Math.max(0, remaining / 20) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(scale, scale);

        if (p.type === 'chibi') {
          ctx.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h);
        } else if (p.type === 'sparkle') {
          drawSparkle(p.size, p.color);
        } else {
          drawRibbon(p.size, p.color);
        }

        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

  }

  function initClickEffects() {
    onMotionInterrupted(() => {
      activeViewTransition?.transition.skipTransition();
      els.sortRandomBtn.classList.remove('is-shuffling');
      document.querySelectorAll('.comic-sfx').forEach((effect) => effect.remove());
    });

    document.addEventListener('click', (e) => {
      if (!motionAllowed() || isTouchActivation(e) || !(e.target instanceof Element)) return;
      const btn = e.target.closest('.skew-btn, .card-cta, .chibi-slot, .cat-tab, .hud-btn, .official-tab, .submit-chibis');
      if (!btn || btn.disabled || btn.matches('#themeToggleBtn, #langToggleBtn, #heroStats button, #broadenBtn, #resetFiltersBtn')) return;

      let originX = e.clientX;
      let originY = e.clientY;
      if (originX === 0 && originY === 0) {
        const rect = btn.getBoundingClientRect();
        originX = rect.left + rect.width / 2;
        originY = rect.top + rect.height / 2;
      }

      const preferredId = btn.dataset.adminId || null;

      const isFever = document.body.classList.contains('fever-mode');
      let sfxText = isFever ? 'KIRAMEKI★' : 'DON!!';
      let sfxColor = isFever ? '#FFC933' : '#FFD100';

      if (btn.dataset.sort === 'random') {
        sfxText = 'SHUFFLE!!';
        sfxColor = '#FFD100';
      } else if (btn.dataset.sort === 'newest') {
        sfxText = 'NEW!!';
        sfxColor = '#00C2E0';
      } else if (preferredId === 'weber') {
        sfxText = 'YURI★';
        sfxColor = '#FF4D8D';
      } else if (preferredId === 'johanna') {
        sfxText = 'YUM!!';
        sfxColor = '#34D399';
      } else if (preferredId === 'dora') {
        sfxText = '???';
        sfxColor = '#A78BFA';
      } else if (preferredId === 'nozomi' || btn.classList.contains('submit-chibis')) {
        sfxText = 'ACA!!';
        sfxColor = '#E62020';
      } else if (btn.classList.contains('card-cta') || btn.id === 'openPosterBtn' || btn.id === 'emptyOfficialBtn' || (btn.classList.contains('skew-btn') && !isFever)) {
        sfxText = isFever ? 'KIRAMEKI★' : 'GO!!';
        sfxColor = isFever ? '#FFC933' : '#FF6B00';
      }

      const play = () => {
        triggerConfettiBurst?.(originX, originY, preferredId);
        spawnComicSfx(originX, originY - 12, sfxText, sfxColor);
      };
      const transition = activeViewTransition?.transition;
      if (transition) {
        transition.ready.then(play, play);
      } else {
        play();
      }
    });
  }

  function preloadOfficialQrs() {
    officialAdmins.forEach((admin) => {
      const im = new Image();
      im.src = admin.qr;
    });
  }

  function playOverlayEffect(overlay, fallbackMs) {
    let timer;
    const armFallback = () => {
      clearTimeout(timer);
      timer = setTimeout(finish, fallbackMs);
    };
    const finish = () => {
      clearTimeout(timer);
      overlay.removeEventListener('animationstart', armFallback);
      overlay.removeEventListener('animationend', finish);
      overlay.classList.remove('is-playing');
      overlay.hidden = true;
    };
    // Layout can delay the first animated frame after the overlay is shown.
    overlay.addEventListener('animationstart', armFallback, { once: true });
    overlay.addEventListener('animationend', finish);
    overlay.hidden = false;
    overlay.classList.add('is-playing');
    armFallback();
    return finish;
  }

  // ===== Opening Manga Slash Curtain =====
  function initIntroSlash() {
    if (!els.introCurtain || !motionAllowed()) return;
    const forceIntro = new URLSearchParams(window.location.search).get('intro') === '1';
    if (!forceIntro && window.location.hash.startsWith('#group=')) return;

    try {
      if (!forceIntro && sessionStorage.getItem('acahku_intro_seen') === '1') {
        return;
      }
      sessionStorage.setItem('acahku_intro_seen', '1');
    } catch (_) {
      if (!forceIntro) return;
    }

    const duration = coarsePointerQuery.matches ? 1000 : 1200;
    els.introCurtain.style.setProperty('--intro-duration', `${duration}ms`);
    const finish = playOverlayEffect(els.introCurtain, duration + 150);
    onMotionInterrupted(finish);
    if (coarsePointerQuery.matches) {
      els.introCurtain.addEventListener('click', finish, { once: true });
    }
  }

  // ===== Secret 燦 · Kirameki Fever Mode =====
  function initKiramekiFever() {
    let feverActive = false;
    let stopCutin = null;
    let tapCount = 0;
    let lastTapAt = 0;
    let tapAnimTimer = null;

    const konamiSeq = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'b',
      'a'
    ];
    let konamiIdx = 0;
    let lastKeyAt = 0;

    onMotionInterrupted(() => {
      stopCutin?.();
      stopCutin = null;
      clearTimeout(tapAnimTimer);
      els.jongSecretBtn?.classList.remove('is-tapped');
    });

    function setFeverMode(active, opts = {}) {
      cancelViewTransition();
      feverActive = Boolean(active);
      document.body.classList.toggle('fever-mode', feverActive);
      if (els.feverExitBtn) {
        const wasFocused = document.activeElement === els.feverExitBtn;
        els.feverExitBtn.hidden = !feverActive;
        if (!feverActive && wasFocused) {
          const crest = els.jongSecretBtn?.getBoundingClientRect();
          const crestVisible = crest && crest.top >= 0 && crest.bottom <= window.innerHeight;
          (crestVisible ? els.jongSecretBtn : els.searchInput).focus({ preventScroll: true });
        }
      }

      if (window.ACA_THEME?.syncMetaColor) {
        window.ACA_THEME.syncMetaColor();
      } else {
        const themeMeta = document.querySelector('meta[name="theme-color"]');
        if (themeMeta) {
          themeMeta.setAttribute('content', feverActive ? '#161542' : '#E01A22');
        }
      }

      try {
        if (feverActive) {
          sessionStorage.setItem('acahku_fever_mode', '1');
        } else {
          sessionStorage.removeItem('acahku_fever_mode');
        }
      } catch (_) {}

      stopCutin?.();
      stopCutin = null;
      if (feverActive && opts.cutin && motionAllowed()) {
        if (els.feverCutin) stopCutin = playOverlayEffect(els.feverCutin, 1000);
        triggerConfettiBurst?.(window.innerWidth * 0.28, window.innerHeight * 0.42);
        triggerConfettiBurst?.(window.innerWidth * 0.72, window.innerHeight * 0.42);
      }

      if (!opts.silent) {
        showToast(zh(feverActive ? '★ 燦 · KIRAMEKI FEVER 模式已开启！' : '已切换回 動 × 燦 日常模式'));
      }
    }

    if (els.jongSecretBtn) {
      els.jongSecretBtn.addEventListener('click', () => {
        if (motionAllowed()) {
          els.jongSecretBtn.classList.add('is-tapped');
          clearTimeout(tapAnimTimer);
          tapAnimTimer = setTimeout(() => {
            els.jongSecretBtn.classList.remove('is-tapped');
          }, 180);
        }

        const now = Date.now();
        if (now - lastTapAt > 2500) {
          tapCount = 0;
        }
        lastTapAt = now;
        tapCount += 1;

        if (!feverActive && (tapCount === 3 || tapCount === 4)) {
          const rect = els.jongSecretBtn.getBoundingClientRect();
          spawnComicSfx(rect.left + rect.width / 2, rect.bottom + 24, `★ ${tapCount}/5`, '#FFC933');
        }

        if (tapCount >= 5) {
          tapCount = 0;
          setFeverMode(!feverActive, { cutin: !feverActive });
        }
      });
    }

    if (els.feverExitBtn) {
      els.feverExitBtn.addEventListener('click', () => {
        setFeverMode(false, { cutin: false });
      });
    }

    document.addEventListener('keydown', (e) => {
      const target = e.target;
      if (e.defaultPrevented || e.repeat || e.isComposing || getOpenModal()) return;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const now = Date.now();
      if (now - lastKeyAt > 4000) {
        konamiIdx = 0;
      }
      lastKeyAt = now;

      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === konamiSeq[konamiIdx]) {
        konamiIdx += 1;
        if (konamiIdx === konamiSeq.length) {
          konamiIdx = 0;
          setFeverMode(!feverActive, { cutin: !feverActive });
        }
      } else {
        konamiIdx = key === konamiSeq[0] ? 1 : 0;
      }
    });

    const feverParam = new URLSearchParams(window.location.search).get('fever');
    let storedFever = false;
    try {
      if (feverParam === '0') {
        sessionStorage.removeItem('acahku_fever_mode');
      } else {
        storedFever = sessionStorage.getItem('acahku_fever_mode') === '1';
      }
    } catch (_) {
      storedFever = false;
    }

    if (feverParam === '1' || (feverParam !== '0' && storedFever)) {
      setFeverMode(true, { cutin: false, silent: true });
    }
  }

  function applyUrlFilterParams() {
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('cat');
    if (cat && categories.some((c) => c.id === cat)) {
      state.category = cat;
    }
    const platform = params.get('platform');
    if (platform === 'wechat' || platform === '微信' || platform === '微信群') {
      state.platform = '微信群';
    } else if (platform === 'qq' || platform === 'QQ' || platform === 'QQ群') {
      state.platform = 'QQ群';
    }
    const q = params.get('q');
    if (q) {
      state.query = q;
      els.searchInput.value = q;
      els.searchClear.hidden = false;
    }
    const sort = params.get('sort');
    if (sort === 'newest' || sort === 'random') {
      state.sort = sort;
    }
  }

  // ===== Init =====
  function init() {
    shuffleGroups();
    snapshotStaticDom();
    state.lang = detectInitialLang();
    applyUrlFilterParams();
    applyLanguage(state.lang, { persist: false, announce: false, animateCards: true });
    syncPressedButtons(els.platformControl, 'platform', state.platform);
    syncPressedButtons(els.sortControl, 'sort', state.sort);
    bindEvents();
    initChibiConfetti();
    initClickEffects();
    initIntroSlash();
    initKiramekiFever();
    initRecapIntegration();
    handleHashDeepLink();
    if (document.readyState === 'complete') {
      setTimeout(preloadOfficialQrs, 800);
    } else {
      window.addEventListener('load', () => setTimeout(preloadOfficialQrs, 800), { once: true });
    }
  }

  init();
})();
