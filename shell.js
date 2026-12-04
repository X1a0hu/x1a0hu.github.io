// HULAB 纸本全局天头与书尾版记挂载脚本
(() => {
  'use strict';

  const cfg = window.SITE_CONFIG || {};
  const siteName = cfg.name || 'HULAB';
  const handle = cfg.handle || '@X1a0hu';
  const githubUrl = cfg.github || 'https://github.com/X1a0hu';
  const sourceUrl = cfg.source || 'https://github.com/X1a0hu/x1a0hu.github.io';

  // 按「文字与人优先、日常兴趣次之」排列目录顺序
  const NAV_ITEMS = [
    { id: 'home', label: '首页', href: './' },
    { id: 'notes', label: '手记', href: './notes.html', section: '手记' },
    { id: 'gallery', label: '浮光', href: './gallery.html', section: '浮光' },
    { id: 'shelf', label: '拾音', href: './shelf.html', section: '拾音' },
    { id: 'about', label: '关于', href: './about.html', section: '关于' },
  ];

  function appendArrowLink(parent, labelText, href, arrowChar, external = true) {
    const a = document.createElement('a');
    a.href = href;
    if (external) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    const text = document.createElement('span');
    text.textContent = labelText;
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = arrowChar;
    a.append(text, arrow);
    parent.appendChild(a);
    return a;
  }

  const headerEl = document.querySelector('[data-site-header]');
  if (headerEl) {
    const activePage = headerEl.getAttribute('data-page') || '';
    const currentItem = NAV_ITEMS.find(item => item.id === activePage);
    const sectionName = headerEl.getAttribute('data-section') || currentItem?.section || '';

    // 为顶栏包一层通栏细线底边（若尚未包裹）
    if (!headerEl.parentElement?.classList.contains('site-header-wrap')) {
      const wrap = document.createElement('div');
      wrap.className = 'site-header-wrap';
      headerEl.parentNode?.insertBefore(wrap, headerEl);
      wrap.appendChild(headerEl);
    }

    headerEl.textContent = '';

    const brand = document.createElement('a');
    brand.className = 'site-brand';
    brand.href = './';
    brand.setAttribute('aria-label', `${siteName}，回到首页`);

    const seal = document.createElement('span');
    seal.className = 'brand-seal';
    seal.setAttribute('aria-hidden', 'true');

    const brandName = document.createElement('span');
    brandName.className = 'site-brand-name';
    brandName.textContent = siteName;
    brand.append(seal, brandName);

    if (sectionName && activePage !== 'home') {
      const sep = document.createElement('span');
      sep.className = 'site-brand-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '/';

      const sec = document.createElement('span');
      sec.className = 'site-brand-section';
      sec.textContent = sectionName;

      brand.append(sep, sec);
    }

    const nav = document.createElement('nav');
    nav.className = 'site-nav';
    nav.setAttribute('aria-label', '全站主导航');

    NAV_ITEMS.forEach(item => {
      if (item.id === 'home' && activePage === 'home') return;
      const a = document.createElement('a');
      a.className = 'site-nav-link';
      a.href = item.href;
      a.textContent = item.label;
      if (item.id === activePage) {
        a.setAttribute('aria-current', 'page');
      }
      nav.appendChild(a);
    });

    const gh = document.createElement('a');
    gh.className = 'site-nav-link';
    gh.href = githubUrl;
    gh.target = '_blank';
    gh.rel = 'noopener noreferrer';
    const ghLabel = document.createElement('span');
    ghLabel.textContent = 'GitHub';
    const ghExt = document.createElement('span');
    ghExt.className = 'site-nav-ext';
    ghExt.setAttribute('aria-hidden', 'true');
    ghExt.textContent = '↗';
    gh.append(ghLabel, ghExt);
    nav.appendChild(gh);

    headerEl.append(brand, nav);
  }

  const footerEl = document.querySelector('[data-site-footer]');
  if (footerEl) {
    const showTop = footerEl.getAttribute('data-back-top') !== 'false';
    footerEl.textContent = '';

    const colophon = document.createElement('div');
    colophon.className = 'footer-colophon';

    const motto = document.createElement('p');
    motto.className = 'footer-motto';
    motto.textContent = '留一点纸上空白，慢慢写，慢慢走。';

    const copy = document.createElement('p');
    copy.className = 'footer-copy';
    copy.textContent = `© ${new Date().getFullYear()} ${siteName} (${handle})`;

    colophon.append(motto, copy);

    const links = document.createElement('div');
    links.className = 'site-footer-links';

    appendArrowLink(links, 'GitHub', githubUrl, '↗', true);
    appendArrowLink(links, '本站源码', sourceUrl, '↗', true);

    if (showTop) {
      appendArrowLink(links, '回到页首', '#top', '↑', false);
    }

    footerEl.append(colophon, links);
  }
})();
