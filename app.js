(function () {
  'use strict';

  const data = window.ACA_DATA;
  if (!data) return;

  const { site, officialAdmins, categories, groups, updateLogs } = data;

  // ===== State =====
  const state = {
    category: 'all',
    platform: 'all',
    sort: 'random',
    query: '',
    randomOrder: new Map(),
    activeGroupId: null,
    activeAdminId: officialAdmins[0].id,
    posterView: false,
    lastFocusedEl: null
  };

  // ===== DOM References =====
  const els = {
    topUpdateTag: document.getElementById('topUpdateTag'),
    topSubmitLink: document.getElementById('topSubmitLink'),
    bannerSubmitLink: document.getElementById('bannerSubmitLink'),
    heroStats: document.getElementById('heroStats'),
    officialAdminStrip: document.getElementById('officialAdminStrip'),
    openPosterBtn: document.getElementById('openPosterBtn'),

    searchInput: document.getElementById('searchInput'),
    searchClear: document.getElementById('searchClear'),
    platformControl: document.getElementById('platformControl'),
    sortControl: document.getElementById('sortControl'),
    sortRandomBtn: document.getElementById('sortRandomBtn'),
    categoryChips: document.getElementById('categoryChips'),
    resultReadout: document.getElementById('resultReadout'),

    cardGrid: document.getElementById('cardGrid'),
    emptyState: document.getElementById('emptyState'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    emptyOfficialBtn: document.getElementById('emptyOfficialBtn'),

    detailOverlay: document.getElementById('detailOverlay'),
    detailClose: document.getElementById('detailClose'),
    detailCoverWrap: document.getElementById('detailCoverWrap'),
    detailBadges: document.getElementById('detailBadges'),
    detailTitle: document.getElementById('detailTitle'),
    detailTags: document.getElementById('detailTags'),
    detailDesc: document.getElementById('detailDesc'),
    detailMeta: document.getElementById('detailMeta'),
    detailQrImg: document.getElementById('detailQrImg'),
    detailQrTip: document.getElementById('detailQrTip'),
    detailDownloadBtn: document.getElementById('detailDownloadBtn'),
    detailCopyBtn: document.getElementById('detailCopyBtn'),

    officialOverlay: document.getElementById('officialOverlay'),
    officialClose: document.getElementById('officialClose'),
    officialTabs: document.getElementById('officialTabs'),
    officialQrBox: document.getElementById('officialQrBox'),
    officialQrImg: document.getElementById('officialQrImg'),
    officialAdminHandle: document.getElementById('officialAdminHandle'),
    officialDownloadBtn: document.getElementById('officialDownloadBtn'),
    officialPosterToggle: document.getElementById('officialPosterToggle'),
    officialPosterToggleLabel: document.getElementById('officialPosterToggleLabel'),

    updateLogTrigger: document.getElementById('updateLogTrigger'),
    footerUpdateTrigger: document.getElementById('footerUpdateTrigger'),
    updateLogOverlay: document.getElementById('updateLogOverlay'),
    updateLogClose: document.getElementById('updateLogClose'),
    updateLogList: document.getElementById('updateLogList'),

    toast: document.getElementById('toast')
  };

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
    title.textContent = group.name;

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

  function downloadImage(src, baseName) {
    const cleanSrc = src.split('?')[0];
    const ext = cleanSrc.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
    const filename = `${baseName}.${ext}`;

    showToast('正在准备二维码图片...');

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          function (blob) {
            if (!blob) {
              triggerDirectDownload(src, filename);
              return;
            }
            const url = URL.createObjectURL(blob);
            triggerDirectDownload(url, filename, () => URL.revokeObjectURL(url));
          },
          mime,
          0.95
        );
      } catch (_) {
        triggerDirectDownload(src, filename);
      }
    };
    img.onerror = function () {
      triggerDirectDownload(src, filename);
    };
    img.src = src;
  }

  function triggerDirectDownload(href, filename, cleanup) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (cleanup) {
      setTimeout(cleanup, 1000);
    }
  }

  function copyShareLink(groupId) {
    const baseUrl = window.location.href.split('#')[0];
    const shareUrl = `${baseUrl}#group=${encodeURIComponent(groupId)}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareUrl)
        .then(() => showToast('已复制该群直达链接！'))
        .catch(() => fallbackCopy(shareUrl));
    } else {
      fallbackCopy(shareUrl);
    }
  }

  function fallbackCopy(text) {
    const input = document.createElement('input');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand('copy');
      showToast('已复制该群直达链接！');
    } catch (_) {
      showToast('复制失败，请手动复制地址栏链接');
    }
    document.body.removeChild(input);
  }

  // ===== Render Hero Stats & Break-Out Chibi Stage =====
  function renderHeroAndSiteInfo() {
    els.topUpdateTag.textContent = site.lastUpdatedShort;
    els.topSubmitLink.href = site.submitUrl;
    els.bannerSubmitLink.href = site.submitUrl;

    const wechatCount = groups.filter((g) => g.platform === '微信群').length;
    const qqCount = groups.filter((g) => g.platform === 'QQ群').length;

    els.heroStats.innerHTML = `
      <span class="stat-chip"><span class="unskew"><strong>${groups.length}</strong> CIRCLES</span></span>
      <span class="stat-chip"><span class="unskew">微信 <strong>${wechatCount}</strong> / QQ <strong>${qqCount}</strong></span></span>
      <span class="stat-chip stat-chip-coral"><span class="unskew">UPDATED <strong>${site.lastUpdatedLabel}</strong></span></span>
    `;
  }

  function renderOfficialStrip() {
    const frag = document.createDocumentFragment();
    officialAdmins.forEach((admin) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chibi-slot';
      btn.setAttribute('data-admin-id', admin.id);
      btn.setAttribute('aria-label', `点击获取群管 ${admin.name} 的微信二维码`);

      const img = document.createElement('img');
      img.className = 'chibi-sticker';
      img.src = admin.avatar;
      img.alt = `${admin.name} Q版看板娘`;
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
      btn.appendChild(img);
      btn.appendChild(plate);

      btn.addEventListener('click', () => openOfficialModal(admin.id, false, btn));
      frag.appendChild(btn);
    });
    els.officialAdminStrip.appendChild(frag);
  }

  function renderCategoryChips() {
    const frag = document.createDocumentFragment();
    categories.forEach((cat) => {
      const count =
        cat.id === 'all'
          ? groups.length
          : groups.filter((g) => g.categories.includes(cat.id)).length;

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `cat-tab${state.category === cat.id ? ' active' : ''}`;
      chip.setAttribute('role', 'tab');
      chip.setAttribute('aria-selected', state.category === cat.id ? 'true' : 'false');
      chip.dataset.category = cat.id;

      const inner = document.createElement('span');
      inner.className = 'unskew';

      const label = document.createElement('span');
      label.textContent = cat.label;

      const badge = document.createElement('span');
      badge.className = 'cat-count';
      badge.textContent = String(count);

      inner.appendChild(label);
      inner.appendChild(badge);
      chip.appendChild(inner);
      frag.appendChild(chip);
    });
    els.categoryChips.innerHTML = '';
    els.categoryChips.appendChild(frag);
  }

  function renderUpdateLogs() {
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
      text.textContent = item.text;

      li.appendChild(time);
      li.appendChild(text);
      frag.appendChild(li);
    });
    els.updateLogList.appendChild(frag);
  }

  // ===== Filtering & Directory Grid =====
  function getFilteredGroups() {
    const rawQuery = state.query.trim().toLowerCase();
    const tokens = rawQuery ? rawQuery.split(/\s+/) : [];

    const filtered = groups.filter((g) => {
      if (state.category !== 'all' && !g.categories.includes(state.category)) {
        return false;
      }
      if (state.platform !== 'all' && g.platform !== state.platform) {
        return false;
      }
      if (tokens.length > 0) {
        const haystack = [g.name, g.admin, g.platform, g.desc, g.tags.join(' '), g.keywords || '']
          .join(' ')
          .toLowerCase();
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

  const cardCache = new Map();
  let hasMountedCards = false;

  function buildCardElement(group, idx) {
    const card = document.createElement('article');
    card.className = `intel-card${group.isNew ? ' is-new' : ''}`;
    card.dataset.groupId = group.id;
    card.style.animationDelay = idx < 6 ? `${idx * 18}ms` : '0ms';

    // Top Catalog Obi Strip
    const obi = document.createElement('div');
    obi.className = 'card-obi';

    const platformTag = document.createElement('span');
    platformTag.className = `obi-platform ${group.platform === 'QQ群' ? 'qq' : 'wechat'}`;
    platformTag.appendChild(platformIcon(group.platform));
    const pLabel = document.createElement('span');
    pLabel.textContent = group.platform;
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
      img.alt = `${group.name} 封面`;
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
    title.textContent = group.name;

    const tagsWrap = document.createElement('div');
    tagsWrap.className = 'card-tags';
    const visibleTags = group.tags.slice(0, 3);
    visibleTags.forEach((tagText) => {
      const tag = document.createElement('span');
      tag.className = 'card-tag';
      const inner = document.createElement('span');
      inner.className = 'unskew';
      inner.textContent = `#${tagText}`;
      tag.appendChild(inner);
      tagsWrap.appendChild(tag);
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
    desc.textContent = group.desc.replace(/\n+/g, ' ');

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
    adminName.textContent = group.admin;
    adminWrap.appendChild(adminLabel);
    adminWrap.appendChild(adminName);

    const cta = document.createElement('button');
    cta.type = 'button';
    cta.className = 'card-cta';
    cta.setAttribute('aria-label', `查看「${group.name}」详情并扫码进群`);

    const ctaInner = document.createElement('span');
    ctaInner.className = 'unskew';
    ctaInner.appendChild(qrSvgIcon());
    const ctaSpan = document.createElement('span');
    ctaSpan.textContent = '扫码进群';
    ctaInner.appendChild(ctaSpan);
    cta.appendChild(ctaInner);

    cta.addEventListener('click', (e) => {
      e.stopPropagation();
      openDetailModal(group.id, true, cta);
    });

    card.addEventListener('click', () => {
      openDetailModal(group.id, true, cta);
    });

    footer.appendChild(adminWrap);
    footer.appendChild(cta);

    card.appendChild(obi);
    card.appendChild(cover);
    card.appendChild(body);
    card.appendChild(footer);
    return card;
  }

  function renderDirectory() {
    const list = getFilteredGroups();
    els.resultReadout.textContent = `显示 ${list.length} / ${groups.length} 个群`;

    if (list.length === 0) {
      els.cardGrid.replaceChildren();
      els.cardGrid.hidden = true;
      els.emptyState.hidden = false;
      hasMountedCards = true;
      return;
    }

    els.emptyState.hidden = true;
    els.cardGrid.hidden = false;

    const frag = document.createDocumentFragment();
    list.forEach((group, idx) => {
      let card = cardCache.get(group.id);
      if (!card) {
        card = buildCardElement(group, idx);
        cardCache.set(group.id, card);
      } else if (hasMountedCards) {
        card.style.animation = 'none';
      }
      frag.appendChild(card);
    });

    els.cardGrid.replaceChildren(frag);
    hasMountedCards = true;
  }

  // ===== Modal Helpers =====
  function anyModalOpen() {
    return (
      !els.detailOverlay.hidden ||
      !els.officialOverlay.hidden ||
      !els.updateLogOverlay.hidden
    );
  }

  function syncScrollLock() {
    document.body.style.overflow = anyModalOpen() ? 'hidden' : '';
  }

  function closeAllModals(restoreFocus = true) {
    const hadDetail = !els.detailOverlay.hidden;
    els.detailOverlay.hidden = true;
    els.officialOverlay.hidden = true;
    els.updateLogOverlay.hidden = true;
    state.activeGroupId = null;

    if (hadDetail && window.location.hash.startsWith('#group=')) {
      try {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch (_) {
        window.location.hash = '';
      }
    }

    syncScrollLock();

    if (restoreFocus && state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
      state.lastFocusedEl = null;
    }
  }

  // ===== Group Detail + QR Modal =====
  function openDetailModal(groupId, updateUrlHash, triggerEl) {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return;

    closeAllModals(false);
    state.lastFocusedEl = triggerEl || document.activeElement;
    state.activeGroupId = group.id;

    // Cover
    els.detailCoverWrap.innerHTML = '';
    if (group.banner) {
      const img = document.createElement('img');
      img.src = group.banner;
      img.alt = `${group.name} 头图`;
      img.addEventListener('error', () => {
        img.remove();
        els.detailCoverWrap.appendChild(buildZineCover(group));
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
    pText.textContent = group.platform;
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

    // Title & Tags
    els.detailTitle.textContent = group.name;
    els.detailTags.innerHTML = '';
    group.tags.forEach((t) => {
      const tag = document.createElement('span');
      tag.className = 'card-tag';
      const inner = document.createElement('span');
      inner.className = 'unskew';
      inner.textContent = `#${t}`;
      tag.appendChild(inner);
      els.detailTags.appendChild(tag);
    });

    // Full Description & Meta
    els.detailDesc.textContent = group.desc;
    els.detailMeta.innerHTML = '';
    const adminMeta = document.createElement('span');
    adminMeta.innerHTML = '群主：';
    const adminStrong = document.createElement('strong');
    adminStrong.textContent = group.admin;
    adminMeta.appendChild(adminStrong);

    const dateMeta = document.createElement('span');
    dateMeta.textContent = `收录日期：${group.addedAt}`;

    els.detailMeta.appendChild(adminMeta);
    els.detailMeta.appendChild(dateMeta);

    // QR Image & Actions
    els.detailQrImg.src = group.qr;
    els.detailQrImg.alt = `${group.name} 入群二维码`;
    els.detailQrTip.textContent =
      group.platform === 'QQ群'
        ? '使用手机 QQ 扫一扫上方二维码入群（移动端可保存图片后扫码）'
        : '微信扫一扫上方二维码加入（手机端可直接长按识别）';

    els.detailDownloadBtn.onclick = () => downloadImage(group.qr, `${group.name}_QR`);
    els.detailCopyBtn.onclick = () => copyShareLink(group.id);

    els.detailOverlay.hidden = false;
    const detailScroll = els.detailOverlay.querySelector('.modal-scroll');
    if (detailScroll) detailScroll.scrollTop = 0;
    syncScrollLock();

    if (updateUrlHash) {
      const nextHash = `#group=${encodeURIComponent(group.id)}`;
      if (window.location.hash !== nextHash) {
        try {
          history.replaceState(null, '', nextHash);
        } catch (_) {
          window.location.hash = nextHash;
        }
      }
    }

    els.detailClose.focus();
  }

  // ===== Official Admin Modal =====
  function renderOfficialTabs() {
    els.officialTabs.innerHTML = '';
    officialAdmins.forEach((admin) => {
      const isActive = !state.posterView && state.activeAdminId === admin.id;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `official-tab${isActive ? ' active' : ''}`;
      tab.dataset.adminId = admin.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');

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
        state.activeAdminId = admin.id;
        state.posterView = false;
        syncOfficialModalContent();
      });

      els.officialTabs.appendChild(tab);
    });
  }

  function syncOfficialModalContent() {
    renderOfficialTabs();
    const admin = officialAdmins.find((a) => a.id === state.activeAdminId) || officialAdmins[0];

    if (state.posterView) {
      els.officialQrBox.classList.add('poster-view');
      els.officialQrImg.src = site.posterThumb;
      els.officialQrImg.alt = 'ACAHKU 微信总群招新完整海报';
      els.officialAdminHandle.innerHTML = '完整招新海报 · 如在手机端长按不便，可点上方切回<strong>单人二维码</strong>';
      els.officialPosterToggleLabel.textContent = '切回单人二维码';
      els.officialDownloadBtn.onclick = () => downloadImage(site.posterFull, 'ACAHKU_微信群招新海报');
    } else {
      els.officialQrBox.classList.remove('poster-view');
      els.officialQrImg.src = admin.qr;
      els.officialQrImg.alt = `群管 ${admin.name} 的微信二维码`;
      els.officialAdminHandle.innerHTML = '';
      const prefix = document.createTextNode(`群管 ${admin.name} · 微信名：`);
      const handleStrong = document.createElement('strong');
      handleStrong.textContent = admin.handle;
      els.officialAdminHandle.appendChild(prefix);
      els.officialAdminHandle.appendChild(handleStrong);
      els.officialPosterToggleLabel.textContent = '查看原版海报';
      els.officialDownloadBtn.onclick = () => downloadImage(admin.qr, `ACAHKU_${admin.name}_QR`);
    }
  }

  function openOfficialModal(adminId, showPoster, triggerEl) {
    closeAllModals(false);
    state.lastFocusedEl = triggerEl || document.activeElement;
    state.activeAdminId = adminId || officialAdmins[0].id;
    state.posterView = Boolean(showPoster);

    syncOfficialModalContent();
    els.officialOverlay.hidden = false;
    const officialScroll = els.officialOverlay.querySelector('.modal-scroll');
    if (officialScroll) officialScroll.scrollTop = 0;
    syncScrollLock();
    els.officialClose.focus();
  }

  // ===== Update Log Modal =====
  function openUpdateLogModal(triggerEl) {
    closeAllModals(false);
    state.lastFocusedEl = triggerEl || document.activeElement;
    els.updateLogOverlay.hidden = false;
    const logScroll = els.updateLogOverlay.querySelector('.modal-scroll');
    if (logScroll) logScroll.scrollTop = 0;
    syncScrollLock();
    els.updateLogClose.focus();
  }

  // ===== Event Bindings =====
  function bindEvents() {
    els.searchInput.addEventListener('input', () => {
      state.query = els.searchInput.value;
      els.searchClear.hidden = state.query.length === 0;
      renderDirectory();
    });

    els.searchClear.addEventListener('click', () => {
      state.query = '';
      els.searchInput.value = '';
      els.searchClear.hidden = true;
      renderDirectory();
      els.searchInput.focus();
    });

    els.platformControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.hud-btn');
      if (!btn) return;
      state.platform = btn.dataset.platform;
      els.platformControl.querySelectorAll('.hud-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderDirectory();
    });

    els.sortControl.addEventListener('click', (e) => {
      const btn = e.target.closest('.hud-btn');
      if (!btn) return;
      const nextSort = btn.dataset.sort;
      if (nextSort === 'random') {
        shuffleGroups();
        els.sortRandomBtn.classList.remove('is-shuffling');
        void els.sortRandomBtn.offsetWidth;
        els.sortRandomBtn.classList.add('is-shuffling');
      }
      state.sort = nextSort;
      els.sortControl.querySelectorAll('.hud-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderDirectory();
    });

    els.categoryChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.cat-tab');
      if (!chip) return;
      state.category = chip.dataset.category;
      els.categoryChips.querySelectorAll('.cat-tab').forEach((c) => {
        const active = c === chip;
        c.classList.toggle('active', active);
        c.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderDirectory();
    });

    els.resetFiltersBtn.addEventListener('click', () => {
      state.category = 'all';
      state.platform = 'all';
      state.query = '';
      els.searchInput.value = '';
      els.searchClear.hidden = true;
      els.platformControl.querySelectorAll('.hud-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.platform === 'all');
      });
      renderCategoryChips();
      renderDirectory();
    });

    els.emptyOfficialBtn.addEventListener('click', () => {
      openOfficialModal(officialAdmins[0].id, false, els.emptyOfficialBtn);
    });

    els.openPosterBtn.addEventListener('click', () => {
      openOfficialModal(officialAdmins[0].id, true, els.openPosterBtn);
    });

    els.officialPosterToggle.addEventListener('click', () => {
      state.posterView = !state.posterView;
      syncOfficialModalContent();
    });

    els.updateLogTrigger.addEventListener('click', () => openUpdateLogModal(els.updateLogTrigger));
    els.footerUpdateTrigger.addEventListener('click', () => openUpdateLogModal(els.footerUpdateTrigger));

    els.detailClose.addEventListener('click', () => closeAllModals(true));
    els.officialClose.addEventListener('click', () => closeAllModals(true));
    els.updateLogClose.addEventListener('click', () => closeAllModals(true));

    [els.detailOverlay, els.officialOverlay, els.updateLogOverlay].forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          closeAllModals(true);
        }
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && anyModalOpen()) {
        closeAllModals(true);
      }
    });

    window.addEventListener('hashchange', handleHashDeepLink);
  }

  function handleHashDeepLink() {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#group=')) {
      const id = decodeURIComponent(hash.slice(7));
      if (groups.some((g) => g.id === id)) {
        openDetailModal(id, false);
      }
    } else if (!els.detailOverlay.hidden) {
      closeAllModals(false);
    }
  }

  // ===== Chibi Confetti Click Burst (Pre-Baked Sprite Canvas + Confetti Drift) =====
  function initChibiConfetti() {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canvas = document.createElement('canvas');
    canvas.className = 'chibi-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const BASE_CHIBI_CSS_H = 44;
    const BASE_ACCENT_CSS = 16;
    const accentColors = ['#00A8EC', '#FFCE1F', '#FF4757'];

    let viewW = window.innerWidth;
    let viewH = window.innerHeight;
    let dpr = viewW <= 720 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let bakedDpr = 0;

    const dirtyRect = { minX: 0, minY: 0, maxX: 0, maxY: 0, valid: false };

    const rawImages = officialAdmins.map((admin) => {
      const img = new Image();
      const entry = { id: admin.id, img, loaded: false, sprite: null };
      img.onload = () => {
        entry.loaded = img.naturalWidth > 0;
        if (entry.loaded) {
          entry.sprite = bakeChibiSprite(img, dpr);
        }
      };
      img.src = admin.confetti || admin.avatar;
      if (img.complete && img.naturalWidth > 0) {
        entry.loaded = true;
      }
      return entry;
    });

    let bakedAccents = [];

    function bakeChibiSprite(img, scaleDpr) {
      const aspect = img.naturalWidth / img.naturalHeight;
      const cssH = BASE_CHIBI_CSS_H;
      const cssW = cssH * aspect;
      const offW = Math.max(1, Math.round(cssW * scaleDpr));
      const offH = Math.max(1, Math.round(cssH * scaleDpr));

      const off = document.createElement('canvas');
      off.width = offW;
      off.height = offH;
      const offCtx = off.getContext('2d');
      if (offCtx) {
        offCtx.drawImage(img, 0, 0, offW, offH);
      }

      return {
        canvas: off,
        cssW,
        cssH,
        halfW: offW * 0.5,
        halfH: offH * 0.5,
        halfDiag: Math.hypot(cssW, cssH) * 0.5
      };
    }

    function bakeAccentSprites(scaleDpr) {
      const out = [];
      const pxSize = Math.max(8, Math.round(BASE_ACCENT_CSS * scaleDpr));
      const cx = pxSize * 0.5;
      const cy = pxSize * 0.5;

      accentColors.forEach((color) => {
        // Sparkle sprite
        const sp = document.createElement('canvas');
        sp.width = pxSize;
        sp.height = pxSize;
        const sCtx = sp.getContext('2d');
        if (sCtx) {
          const r = 5.4 * scaleDpr;
          const inner = 1.7 * scaleDpr;
          sCtx.beginPath();
          sCtx.moveTo(cx, cy - r);
          sCtx.lineTo(cx + inner, cy - inner);
          sCtx.lineTo(cx + r, cy);
          sCtx.lineTo(cx + inner, cy + inner);
          sCtx.lineTo(cx, cy + r);
          sCtx.lineTo(cx - inner, cy + inner);
          sCtx.lineTo(cx - r, cy);
          sCtx.lineTo(cx - inner, cy - inner);
          sCtx.closePath();
          sCtx.fillStyle = color;
          sCtx.fill();
          sCtx.lineWidth = Math.max(1, 1.1 * scaleDpr);
          sCtx.strokeStyle = '#121826';
          sCtx.stroke();
        }
        out.push({
          isRibbon: false,
          canvas: sp,
          cssW: BASE_ACCENT_CSS,
          cssH: BASE_ACCENT_CSS,
          halfW: cx,
          halfH: cy,
          halfDiag: 10
        });

        // Ribbon sprite
        const rb = document.createElement('canvas');
        rb.width = pxSize;
        rb.height = pxSize;
        const rCtx = rb.getContext('2d');
        if (rCtx) {
          const rw = 10.5 * scaleDpr;
          const rh = 5.2 * scaleDpr;
          const skew = 1.6 * scaleDpr;
          rCtx.beginPath();
          rCtx.moveTo(cx - rw * 0.5 + skew, cy - rh * 0.5);
          rCtx.lineTo(cx + rw * 0.5, cy - rh * 0.5);
          rCtx.lineTo(cx + rw * 0.5 - skew, cy + rh * 0.5);
          rCtx.lineTo(cx - rw * 0.5, cy + rh * 0.5);
          rCtx.closePath();
          rCtx.fillStyle = color;
          rCtx.fill();
          rCtx.lineWidth = Math.max(1, 1.1 * scaleDpr);
          rCtx.strokeStyle = '#121826';
          rCtx.stroke();
        }
        out.push({
          isRibbon: true,
          canvas: rb,
          cssW: BASE_ACCENT_CSS,
          cssH: BASE_ACCENT_CSS,
          halfW: cx,
          halfH: cy,
          halfDiag: 9
        });
      });

      return out;
    }

    function rebuildBakedSprites() {
      bakedDpr = dpr;
      rawImages.forEach((entry) => {
        if (entry.loaded && entry.img.naturalWidth > 0) {
          entry.sprite = bakeChibiSprite(entry.img, dpr);
        }
      });
      bakedAccents = bakeAccentSprites(dpr);
    }

    function resizeCanvas() {
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      dpr = viewW <= 720 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      dirtyRect.valid = false;
      if (dpr !== bakedDpr) {
        rebuildBakedSprites();
      }
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const particles = [];
    let rafId = null;
    let lastTime = 0;

    function pickChibiSprite(preferredId) {
      const ready = [];
      for (let i = 0; i < rawImages.length; i++) {
        if (rawImages[i].sprite) ready.push(rawImages[i]);
      }
      if (ready.length === 0) return null;
      if (preferredId && Math.random() < 0.52) {
        for (let i = 0; i < ready.length; i++) {
          if (ready[i].id === preferredId) return ready[i].sprite;
        }
      }
      return ready[Math.floor(Math.random() * ready.length)].sprite;
    }

    function spawnChibiBurst(originX, originY, preferredId) {
      if (reducedMotionQuery.matches) return;

      const isMobile = viewW <= 720;
      const maxParticles = isMobile ? 110 : 180;
      const chibiCount = 12;
      const accentCount = 10;
      const batchSize = chibiCount + accentCount;

      if (particles.length + batchSize > maxParticles) {
        particles.splice(0, particles.length + batchSize - maxParticles);
      }

      // 12 tiny chibis popping up and drifting gently down
      for (let i = 0; i < chibiCount; i++) {
        const sprite = pickChibiSprite(preferredId);
        if (!sprite) continue;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.75;
        const speed = (isMobile ? 7.8 : 8.5) + Math.random() * 6.5;
        const targetCssH = 26 + Math.random() * 12;

        particles.push({
          sprite,
          isRibbon: false,
          x: originX + (Math.random() - 0.5) * 16,
          y: originY + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: (Math.random() - 0.5) * 0.45,
          vr: (Math.random() - 0.5) * 0.11,
          swayAmp: 0.75 + Math.random() * 1.15,
          swayFreq: 0.065 + Math.random() * 0.055,
          phase: Math.random() * Math.PI * 2,
          flipFreq: 0,
          flipPhase: 0,
          baseScale: targetCssH / BASE_CHIBI_CSS_H,
          age: 0,
          maxAge: 150 + Math.random() * 70
        });
      }

      // 10 crisp anime sparkles & fluttering ribbons
      for (let i = 0; i < accentCount; i++) {
        if (bakedAccents.length === 0) continue;
        const accent = bakedAccents[Math.floor(Math.random() * bakedAccents.length)];
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.95;
        const speed = (isMobile ? 8.2 : 9.0) + Math.random() * 6.8;

        particles.push({
          sprite: accent.canvas ? accent : null,
          isRibbon: accent.isRibbon,
          x: originX + (Math.random() - 0.5) * 14,
          y: originY + (Math.random() - 0.5) * 8,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          rot: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.16,
          swayAmp: 0.9 + Math.random() * 1.35,
          swayFreq: 0.08 + Math.random() * 0.07,
          phase: Math.random() * Math.PI * 2,
          flipFreq: accent.isRibbon ? 0.14 + Math.random() * 0.12 : 0,
          flipPhase: Math.random() * Math.PI * 2,
          baseScale: 0.8 + Math.random() * 0.4,
          age: 0,
          maxAge: 135 + Math.random() * 65
        });
      }

      if (particles.length > 0 && !rafId) {
        canvas.style.display = 'block';
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function tick(now) {
      const dt = Math.min((now - lastTime) / 16.6667, 2.5);
      lastTime = now;

      // Clear only previous frame's dirty bounding rectangle
      if (dirtyRect.valid) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        const cx = Math.max(0, Math.floor(dirtyRect.minX * dpr) - 3);
        const cy = Math.max(0, Math.floor(dirtyRect.minY * dpr) - 3);
        const cw = Math.min(canvas.width - cx, Math.ceil((dirtyRect.maxX - dirtyRect.minX) * dpr) + 6);
        const ch = Math.min(canvas.height - cy, Math.ceil((dirtyRect.maxY - dirtyRect.minY) * dpr) + 6);
        if (cw > 0 && ch > 0) {
          ctx.clearRect(cx, cy, cw, ch);
        }
      }

      let nextMinX = viewW;
      let nextMinY = viewH;
      let nextMaxX = 0;
      let nextMaxY = 0;
      let hasVisible = false;
      let lastAlpha = 1;

      const airDrag = Math.pow(0.955, dt);
      const termDamp = Math.pow(0.92, dt);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt;
        p.vx *= airDrag;
        p.vy += 0.34 * dt;
        if (p.vy > 2.2) {
          p.vy = 2.2 + (p.vy - 2.2) * termDamp;
        }

        const driftFactor = Math.min(1, Math.max(0, (p.vy + 2) / 5));
        const sway = Math.sin(p.age * p.swayFreq + p.phase) * p.swayAmp * driftFactor;
        p.x += (p.vx + sway) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;

        if (p.age >= p.maxAge || p.y > viewH + 50 || p.x < -60 || p.x > viewW + 60) {
          particles.splice(i, 1);
          continue;
        }

        let popScale = 1;
        if (p.age < 6) {
          popScale = 0.4 + (p.age / 6) * 0.68;
        } else if (p.age < 10) {
          popScale = 1.08 - ((p.age - 6) / 4) * 0.08;
        }

        const remaining = p.maxAge - p.age;
        const alpha = remaining < 24 ? Math.max(0, remaining / 24) : 1;
        if (alpha !== lastAlpha) {
          ctx.globalAlpha = alpha;
          lastAlpha = alpha;
        }

        const scale = popScale * p.baseScale;
        const cos = Math.cos(p.rot);
        const sin = Math.sin(p.rot);
        const flipY = p.isRibbon ? Math.cos(p.age * p.flipFreq + p.flipPhase) : 1;

        ctx.setTransform(
          cos * scale,
          sin * scale,
          -sin * scale * flipY,
          cos * scale * flipY,
          p.x * dpr,
          p.y * dpr
        );
        ctx.drawImage(p.sprite.canvas, -p.sprite.halfW, -p.sprite.halfH);

        const pad = p.sprite.halfDiag * scale + 3;
        if (p.x - pad < nextMinX) nextMinX = p.x - pad;
        if (p.y - pad < nextMinY) nextMinY = p.y - pad;
        if (p.x + pad > nextMaxX) nextMaxX = p.x + pad;
        if (p.y + pad > nextMaxY) nextMaxY = p.y + pad;
        hasVisible = true;
      }

      if (hasVisible) {
        dirtyRect.minX = nextMinX;
        dirtyRect.minY = nextMinY;
        dirtyRect.maxX = nextMaxX;
        dirtyRect.maxY = nextMaxY;
        dirtyRect.valid = true;
      } else {
        dirtyRect.valid = false;
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.display = 'none';
        rafId = null;
      }
    }

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.skew-btn, .card-cta, .chibi-slot, .cat-tab, .hud-btn, .official-tab');
      if (!btn) return;
      if (btn.classList.contains('modal-close') || btn.id === 'searchClear' || btn.disabled) return;

      let originX = e.clientX;
      let originY = e.clientY;
      if (originX === 0 && originY === 0) {
        const rect = btn.getBoundingClientRect();
        originX = rect.left + rect.width / 2;
        originY = rect.top + rect.height / 2;
      }

      const preferredId = btn.dataset.adminId || null;
      spawnChibiBurst(originX, originY, preferredId);
    });
  }

  // ===== Init =====
  function init() {
    shuffleGroups();
    renderHeroAndSiteInfo();
    renderOfficialStrip();
    renderCategoryChips();
    renderUpdateLogs();
    renderDirectory();
    bindEvents();
    initChibiConfetti();
    handleHashDeepLink();
  }

  init();
})();
