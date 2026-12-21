(() => {
  'use strict';

  const { categories = {}, handle } = window.SHELF_CONFIG || {};
  const { icon } = window.HULAB;
  const hero = document.getElementById('hero-stage');
  const explore = hero.querySelector('.explore');
  const collection = document.getElementById('collection');
  const footer = document.querySelector('.site-footer');
  const homeTitle = document.title;
  const track = document.getElementById('reel-track');
  const shows = document.getElementById('shows');
  const directory = document.getElementById('directory');

  if (handle) {
    const badge = document.getElementById('handle');
    badge.textContent = handle;
    badge.hidden = false;
  }

  function element(tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  // Native lazy loading can fetch the entire horizontal reel on the first screen.
  const artwork = 'IntersectionObserver' in window && new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      target.src = target.dataset.src;
      delete target.dataset.src;
    }
  }, { rootMargin: '240px 0px', scrollMargin: '0px 240px' });

  function itemLink(list, kind, item, index) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = `./shelf.html?kind=${kind}&item=${index}`;
    const cover = element('span', 'artwork');
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.onerror = () => { cover.textContent = item.title; };
    if (artwork) {
      img.dataset.src = item.cover;
      artwork.observe(img);
    } else img.src = item.cover;
    cover.append(img);
    link.append(cover);
    li.append(link);
    list.append(li);
    return link;
  }

  // Keep native touch scrolling, scroll snapping and tab navigation in sync.
  function startReel() {
    const prev = document.getElementById('reel-prev');
    const next = document.getElementById('reel-next');
    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      prev.parentElement.hidden = max <= 1;
      prev.disabled = track.scrollLeft < 1;
      next.disabled = track.scrollLeft >= max - 1;
    };
    function move(direction) {
      const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
      const page = Math.round(track.clientWidth / step);
      track.scrollBy({ left: direction * page * step });
    }
    prev.onclick = () => move(-1);
    next.onclick = () => move(1);
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
    update();
  }

  function buildCollection() {
    const albums = categories.albums?.items ?? [];
    albums.forEach((item, index) => {
      const link = itemLink(track, 'albums', item, index);
      link.append(element('strong', 'record-title', item.title), element('span', 'record-meta', `${item.creator} · ${item.year}`));
      link.title = `${item.title} / ${item.creator}`;
    });
    if (albums.length > 1) startReel();
    document.getElementById('reel-stage').hidden = !albums.length;

    const tickets = categories.tickets?.items ?? [];
    tickets.map((item, index) => ({ item, index }))
      .sort((a, b) => b.item.date.localeCompare(a.item.date))
      .forEach(({ item, index }) => {
        const link = itemLink(shows, 'tickets', item, index);
        const date = element('time', 'show-date', item.date);
        date.dateTime = item.date.split('–')[0].replaceAll('.', '-');
        const title = element('span', 'show-info');
        title.append(element('strong', '', item.title), element('span', '', item.creator));
        link.append(date, title, element('span', 'show-venue', item.venue));
        link.insertAdjacentHTML('beforeend', icon('arrow-up-right'));
      });
    document.getElementById('route-stage').hidden = !tickets.length;

    for (const [key, category] of Object.entries(categories)) {
      if (!category.items.length) continue;
      const link = document.createElement('a');
      const query = new URLSearchParams({ kind: key });
      if (key === 'albums') query.set('look', 'covers');
      link.href = `./shelf.html?${query}`;
      link.append(category.cnLabel);
      link.insertAdjacentHTML('beforeend', icon('arrow-up-right'));
      directory.append(link);
    }
  }

  // Use a fragment so Back, Forward and direct links work under file:// too.
  let built = false;
  function showView(event) {
    const browsing = location.hash === '#collection' || location.hash === '#spaces';
    if (hero.hidden === browsing) return;
    hero.hidden = browsing;
    collection.hidden = footer.hidden = !browsing;
    document.body.classList.toggle('browsing', browsing);
    document.title = browsing ? `我的收藏 · ${window.SITE_CONFIG?.name || 'HULAB'}` : homeTitle;
    document.querySelector('.skip-link').href = browsing ? '#collection' : '#main-content';
    if (browsing && !built) {
      buildCollection();
      built = true;
    }
    if (event) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const target = browsing ? collection.querySelector('h1') : explore;
      target.focus({ preventScroll: true });
    }
  }
  explore.href = '#collection';
  window.addEventListener('hashchange', showView);
  showView();
})();
