(function () {
  'use strict';

  const STORAGE_KEY = 'acahku_theme';
  const DARK_META = '#0E0F16';
  const LIGHT_META = '#E01A22';
  const FEVER_META = '#161542';
  const media = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)')
    : null;

  let forcedTheme = null;
  let currentTheme = 'light';

  function readStoredTheme() {
    try {
      const val = localStorage.getItem(STORAGE_KEY);
      return val === 'dark' || val === 'light' ? val : null;
    } catch {
      return null;
    }
  }

  function writeStoredTheme(theme) {
    try {
      if (theme === 'dark' || theme === 'light') {
        localStorage.setItem(STORAGE_KEY, theme);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  function systemTheme() {
    return media && media.matches ? 'dark' : 'light';
  }

  function resolveInitialTheme() {
    let param = '';
    try {
      param = (new URLSearchParams(window.location.search).get('theme') || '').toLowerCase();
    } catch {
      param = '';
    }

    if (param === 'dark' || param === 'light') {
      forcedTheme = param;
      return param;
    }

    if (param === 'auto') {
      forcedTheme = null;
      writeStoredTheme(null);
      return systemTheme();
    }

    return readStoredTheme() || systemTheme();
  }

  function syncMetaColor() {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (!themeMeta) return;
    const isFever = Boolean(document.body && document.body.classList.contains('fever-mode'));
    const nextColor = isFever ? FEVER_META : (currentTheme === 'dark' ? DARK_META : LIGHT_META);
    themeMeta.setAttribute('content', nextColor);
  }

  function syncToggleButtons(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const isDark = currentTheme === 'dark';
    const label = isDark ? '切换为浅色模式' : '切换为深色模式';
    root.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
    });
  }

  function applyDomTheme(theme) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = currentTheme;
    syncMetaColor();
    syncToggleButtons();
  }

  function setTheme(theme, { persist = true, source = 'api' } = {}) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    if (persist) {
      forcedTheme = null;
      writeStoredTheme(normalized);
    }
    const prev = currentTheme;
    applyDomTheme(normalized);
    if (prev !== currentTheme || source === 'user') {
      window.dispatchEvent(new CustomEvent('acahku:themechange', {
        detail: { theme: currentTheme, isDark: currentTheme === 'dark', source }
      }));
    }
    return currentTheme;
  }

  function toggle(source = 'user') {
    return setTheme(currentTheme === 'dark' ? 'light' : 'dark', { persist: true, source });
  }

  // Apply synchronously before first paint to avoid white flash
  applyDomTheme(resolveInitialTheme());

  if (media) {
    const onMediaChange = () => {
      if (forcedTheme || readStoredTheme()) return;
      setTheme(systemTheme(), { persist: false, source: 'system' });
    };
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onMediaChange);
    } else if (typeof media.addListener === 'function') {
      media.addListener(onMediaChange);
    }
  }

  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY || forcedTheme) return;
    const next = e.newValue === 'dark' || e.newValue === 'light' ? e.newValue : systemTheme();
    setTheme(next, { persist: false, source: 'storage' });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      syncMetaColor();
      syncToggleButtons();
    }, { once: true });
  }

  window.ACA_THEME = {
    getTheme: () => currentTheme,
    isDark: () => currentTheme === 'dark',
    syncMetaColor,
    syncToggleButtons,
    setTheme,
    toggle
  };
})();
