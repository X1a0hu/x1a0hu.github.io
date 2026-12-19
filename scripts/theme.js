// The exhibit shares the palette but has its own toolbar without a theme button.
(() => {
  'use strict';

  const key = 'hulab.theme';
  const root = document.documentElement;
  const chromeColor = document.querySelector('meta[name="theme-color"]');
  const palette = { dark: chromeColor.content, light: chromeColor.dataset.light || '#f3f6fb' };
  let button;

  function apply(theme) {
    root.dataset.theme = theme === 'light' ? 'light' : 'dark';
    chromeColor.content = palette[root.dataset.theme];
    if (!button) return;
    button.title = root.dataset.theme === 'dark' ? '切换到浅色' : '切换到深色';
    button.setAttribute('aria-label', button.title);
  }

  function restore() {
    let theme = window.SHELF_CONFIG?.defaultTheme;
    try { theme = localStorage.getItem(key) || theme; } catch { /* Private browsing */ }
    apply(theme);
  }

  // Apply saved colors before loading styles, then pick up the deferred header
  // and the site's configured default once they are available.
  restore();
  document.addEventListener('DOMContentLoaded', () => {
    button = document.getElementById('toggle-theme');
    restore();
    button?.addEventListener('click', () => {
      apply(root.dataset.theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* Session only */ }
    });
  });
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => { if (event.key === key) restore(); });
})();
