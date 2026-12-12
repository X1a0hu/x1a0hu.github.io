(() => {
  'use strict';

  const { page } = document.body.dataset;
  const profile = window.SITE_CONFIG || {};
  const root = document.documentElement;
  const base = page === '404' && location.protocol !== 'file:' ? '/' : './';
  const nav = { home: '首页', shelf: '书影音', notes: '笔记', about: '关于' };
  const pageLink = key => `${base}${key === 'home' ? 'index' : key}.html`;
  const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${window.HULAB_ICONS[name]}</svg>`;
  window.HULAB = { icon };

  // Keep the HTML links usable before scripts run, including under file://.
  const header = document.querySelector('.site-header');
  header.innerHTML = `
    <div class="container masthead">
      <a class="brand" href="${pageLink('home')}"><img src="${base}favicon.svg" width="36" height="32" alt=""><span data-profile="name">HULAB</span></a>
      <nav id="primary-nav" aria-label="主导航">
        ${Object.entries(nav).map(([key, text]) => `
          <a href="${pageLink(key)}" ${page === key ? 'aria-current="page"' : ''}>${text}</a>`).join('')}
      </nav>
      <div class="utilities">
        <a class="github" data-link="github" href="https://github.com/X1a0hu" target="_blank" rel="noopener noreferrer" aria-label="GitHub（新标签页）">
          ${icon('github')}<span>GitHub</span>${icon('arrow-up-right')}
        </a>
        <button id="toggle-theme" class="tool" type="button">${icon('sun')}${icon('moon')}</button>
        <button id="menu" class="tool" type="button" aria-expanded="false" aria-label="主菜单" aria-controls="primary-nav">${icon('menu')}${icon('x')}</button>
      </div>
    </div>`;
  document.querySelector('.site-footer').innerHTML = `
    <div class="container foot-row">
      <span>© ${new Date().getFullYear()} <b data-profile="name">HULAB</b></span>
      <a data-link="source" href="https://github.com/X1a0hu/x1a0hu.github.io" target="_blank" rel="noopener noreferrer">本站源码 ${icon('arrow-up-right')}</a>
      <button type="button" class="circle" aria-label="回到顶部" title="回到顶部">${icon('arrow-up')}</button>
    </div>`;
  document.querySelector('.foot-row button').addEventListener('click', () => {
    document.querySelector('.brand').focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });

  document.querySelectorAll('[data-profile]').forEach(node => {
    const text = profile[node.dataset.profile];
    if (text) node.textContent = text;
  });
  document.querySelectorAll('[data-link]').forEach(node => {
    try {
      const url = new URL(profile[node.dataset.link]);
      if (url.protocol === 'https:') node.href = url.href;
    } catch { /* Keep the static link for an incomplete config. */ }
  });
  document.querySelectorAll('[data-icon]').forEach(node => {
    node.outerHTML = icon(node.dataset.icon);
  });
  if (profile.name) document.title = document.title.replace('HULAB', () => profile.name);
  const socialTitle = document.querySelector('meta[property="og:title"]');
  if (socialTitle) socialTitle.content = document.title;

  const toggle = document.getElementById('toggle-theme');
  const themeKey = 'hulab.theme';
  function setTheme(theme) {
    root.dataset.theme = theme === 'light' ? 'light' : 'dark';
    const dark = root.dataset.theme === 'dark';
    toggle.title = dark ? '切换到浅色' : '切换到深色';
    toggle.setAttribute('aria-label', toggle.title);
    document.querySelector('meta[name="theme-color"]').content = dark || page === 'home' ? '#111111' : '#f6f5f1';
  }
  let initial = window.SHELF_CONFIG?.defaultTheme ?? 'dark';
  try { initial = localStorage.getItem(themeKey) || initial; } catch { /* Private browsing */ }
  setTheme(initial);
  toggle.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    try { localStorage.setItem(themeKey, root.dataset.theme); } catch { /* Session only */ }
  });

  const menu = document.getElementById('menu');
  function setMenu(open) {
    header.classList.toggle('expanded', open);
    menu.setAttribute('aria-expanded', String(open));
  }
  menu.addEventListener('click', () => {
    const opening = !header.classList.contains('expanded');
    setMenu(opening);
    if (opening) document.querySelector('#primary-nav a').focus();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.classList.contains('expanded')) {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!header.contains(event.target) || event.target.closest('a')) setMenu(false);
  });
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
  });

  // Use native dialogs on home, and leave modified clicks to the browser.
  if (page !== 'home' || !window.HTMLDialogElement) return;
  for (const key of ['notes', 'about']) {
    const link = header.querySelector(`a[href="${pageLink(key)}"]`);
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (header.classList.contains('expanded')) {
        setMenu(false);
        menu.focus();
      }
      const dialog = document.createElement('dialog');
      dialog.className = 'panel';
      dialog.setAttribute('aria-label', nav[key]);
      dialog.innerHTML = `<button class="circle close-panel" type="button" aria-label="关闭" autofocus>${icon('x')}</button>`;
      const content = document.getElementById(`${key}-content`).content.cloneNode(true);
      content.querySelector('p').textContent = profile[key];
      const github = content.querySelector('a');
      if (github) github.href = header.querySelector('.github').href;
      dialog.append(content);
      document.body.append(dialog);
      dialog.querySelector('button').onclick = () => dialog.close();
      dialog.addEventListener('close', () => dialog.remove());
      dialog.addEventListener('click', e => {
        const rect = dialog.getBoundingClientRect();
        if (e.target === dialog && (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)) dialog.close();
      });
      dialog.showModal();
    });
  }
})();
