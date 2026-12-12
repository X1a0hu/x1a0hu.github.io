(() => {
  'use strict';

  const {
    createLibrary, toParams, el, itemFormats, appendFormatBadges, createCoverImg,
    renderStage, updateStage, SPINE_MAP, exportShelf,
  } = window.HulabShelf;
  const config = window.SHELF_CONFIG || {};
  const library = createLibrary(config);
  const profile = {
    siteName: window.SITE_CONFIG?.name || 'HULAB',
    shelfTitle: config.title || '书影音',
    handle: config.handle || '',
  };
  const byId = id => document.getElementById(id);
  const tabs = byId('tabs');
  const filters = byId('era-picker');
  const looks = byId('look');
  const search = byId('shelf-filter');
  const jacket = byId('toggle-jacket');
  const stage = byId('media-stage');
  const titles = byId('titles');
  const spotlight = byId('spotlight');
  const download = byId('download-png');
  let view;
  let showJacket = jacket.getAttribute('aria-pressed') === 'true';

  function text(id, value) {
    const node = byId(id);
    if (node) node.textContent = value ?? '';
  }

  function pressed(button, active, className = 'is-active') {
    button.classList.toggle(className, active);
    button.setAttribute('aria-pressed', String(active));
  }

  const icons = {
    cds: 'library', tapes: 'cassette-tape', covers: 'layout-grid', vinyl: 'disc-3',
    spin: 'disc-3', player: 'audio-lines', vhs: 'cassette-tape', dvd: 'disc-3',
    spines: 'library', books: 'book-open', scenes: 'film', stubs: 'ticket',
    timeline: 'clock-3', wall: 'panels-top-left',
  };
  const labels = {
    Player: '曲目', Covers: '封面', 'Vinyl Spin': '唱机', CDs: 'CD 架',
    Posters: '海报', Scenes: '画幅', Spines: '书脊', Books: '立体书',
  };

  function categoryButton(kind) {
    const category = library.categories[kind];
    const button = el('button', 'tab-btn');
    button.dataset.kind = kind;
    button.append(el('span', 'tab-label', category.cnLabel || category.label),
      el('span', 'tab-count', category.items.length));
    return button;
  }

  function lookButton(look) {
    const button = el('button', 'look-btn');
    button.dataset.look = look.id;
    const swatch = el('span', 'look-swatch');
    swatch.setAttribute('aria-hidden', 'true');
    swatch.innerHTML = window.HULAB.icon(icons[look.id] || 'layout-grid');
    button.append(swatch, el('span', '', labels[look.label] || look.label));
    if (view.category.filterMode === 'format') button.append(el('span', 'look-count', look.count));
    return button;
  }

  // Keep the active controls in the DOM so changing the view doesn't lose focus.
  function updateControls(changedCategory) {
    if (changedCategory) {
      filters.replaceChildren(...view.filters.map(option => {
        const button = el('button', 'seg-btn', option.label);
        button.dataset.filter = option.id;
        return button;
      }));
      looks.replaceChildren(...view.looks.map(lookButton));
    }
    for (const tab of tabs.children) pressed(tab, tab.dataset.kind === view.kind);
    for (const button of filters.children) {
      const partial = view.filter === 'all' && view.look.available.length > 1;
      pressed(button, !partial && button.dataset.filter === view.filter);
    }
    for (const button of looks.children) pressed(button, button.dataset.look === view.look.id);
    if (search.value !== view.q) search.value = view.q;
    jacket.hidden = !SPINE_MAP[view.look.id];
    jacket.disabled = !view.items.length;
    download.disabled = !view.items.length;
    const name = view.category.cnLabel || view.category.label;
    text('shelf-heading', name);
    text('category-count', view.items.length);
    text('index-summary', `共 ${view.items.length} 项`);
  }

  function indexRow(item, index) {
    const li = el('li');
    const button = el('button', 'line');
    button.dataset.idx = index;
    const mark = el('span', 'line-mark');
    const img = createCoverImg(item, view.kind, '');
    img.alt = '';
    mark.append(img);
    const meta = el('span', 'line-meta');
    const who = [item.creator, item.date || item.year, item.city].filter(Boolean).join(' · ');
    meta.append(el('span', 'line-title', item.title), el('span', 'line-who', who));
    button.append(mark, el('span', 'line-num', String(index + 1).padStart(2, '0')), meta);
    if (itemFormats(item).length) {
      const tags = el('span', 'line-formats');
      appendFormatBadges(tags, itemFormats(item), true);
      button.append(tags);
    }
    li.append(button);
    return li;
  }

  function updateSelection() {
    const item = view.items[view.index];
    spotlight.hidden = !item;
    if (!item) return;
    for (const list of [stage, titles]) {
      for (const button of list.querySelectorAll('button[data-idx]')) {
        pressed(button, Number(button.dataset.idx) === view.index, 'is-selected');
      }
    }
    updateStage(stage, view, showJacket);
    const inspect = byId('inspect-object');
    const models = window.HulabCatalog.filter(model => model.item === item);
    const model = models.find(model => model.format === view.filter) || models[0];
    inspect.hidden = !model;
    if (model) inspect.href = model.url;
    const ticket = view.kind === 'tickets';
    byId('spotlight-cover-wrap').replaceChildren(createCoverImg(item, view.kind, 'art-img', true));
    text('spotlight-rank', `#${String(view.index + 1).padStart(2, '0')}`);
    text('spotlight-year', item.date || item.year);
    text('spotlight-title', item.title);
    text('spotlight-creator', [item.creator, item.venue].filter(Boolean).join(' · '));
    text('spotlight-note', item.note);
    const details = ticket ? [item.city, item.price].filter(Boolean).join(' · ') : '';
    text('spotlight-rating', details);
    byId('spotlight-rating').hidden = !details;
    const edition = ticket && item.serial ? `票号 ${item.serial}` : item.edition;
    text('spotlight-edition', edition);
    byId('spotlight-edition').hidden = !edition;
    const tags = byId('spotlight-formats');
    tags.replaceChildren();
    if (item.seat) tags.append(el('span', 'format-tag fmt-ticket', item.seat));
    if (item.isSample) tags.append(el('span', 'ticket-sample-pill is-inline', '示例票根'));
    appendFormatBadges(tags, itemFormats(item));
    byId('spot-prev').disabled = byId('spot-next').disabled = view.items.length < 2;
  }

  // Some browsers disallow query changes via pushState on file:// URLs.
  function writeURL(replace = false) {
    const params = toParams(view);
    const url = new URL(location.href);
    if (location.protocol === 'file:') url.hash = `shelf?${params}`;
    else url.search = params;
    if (url.href === location.href) return;
    const method = replace ? 'replaceState' : 'pushState';
    history[method](null, '', url);
  }

  function render(request) {
    const previous = view;
    view = library.view(request);
    updateControls(previous?.kind !== view.kind);
    if (previous?.kind !== view.kind || previous.look.id !== view.look.id ||
        previous.filter !== view.filter || previous.q !== view.q) {
      renderStage(stage, view);
      titles.replaceChildren(...view.items.map(indexRow));
    }
    updateSelection();
  }

  function restore() {
    const local = location.protocol === 'file:' && location.hash.startsWith('#shelf?');
    const query = local ? location.hash.slice(7) : location.search;
    render(Object.fromEntries(new URLSearchParams(query)));
  }

  function select(index) {
    if (index === view.index || !view.items[index]) return;
    view.index = index;
    updateSelection();
    writeURL();
  }

  text('shelf-title', profile.shelfTitle);
  pressed(jacket, showJacket, 'is-on');
  text('total-count', library.total.toLocaleString());
  if (!library.keys.length) {
    stage.replaceChildren(el('p', 'shelf-empty', '还没有收藏。'));
    spotlight.hidden = true;
    jacket.hidden = true;
    search.disabled = download.disabled = true;
    text('category-count', '0');
    return;
  }

  tabs.replaceChildren(...library.keys.map(categoryButton));
  for (const control of [tabs, filters, looks]) {
    control.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      const { kind, filter, look } = button.dataset;
      if (kind) render({ kind });
      else {
        const byFormat = view.category.filterMode === 'format';
        const item = view.category.items.indexOf(view.items[view.index]);
        render({
          kind: view.kind, item, q: view.q,
          filter: filter || (byFormat ? undefined : view.filter),
          look: look || (byFormat && filter === 'all' ? undefined : view.look.id),
        });
      }
      writeURL();
    });
  }
  function onSearch(event) {
    if (event.isComposing || view.q === search.value) return;
    render({ kind: view.kind, filter: view.filter, look: view.look.id, q: search.value });
    writeURL(true);
  }
  search.addEventListener('input', onSearch);
  search.addEventListener('compositionend', onSearch);
  stage.addEventListener('click', event => {
    if (event.target.closest('[data-clear]')) {
      render({ kind: view.kind, filter: 'all' });
      writeURL();
      search.focus();
    }
  });
  for (const list of [stage, titles]) {
    list.addEventListener('click', event => {
      const button = event.target.closest('button[data-idx]');
      if (!button) return;
      select(Number(button.dataset.idx));
      if (list === titles && spotlight.getBoundingClientRect().top < 0) {
        spotlight.scrollIntoView({ block: 'center' });
        spotlight.focus({ preventScroll: true });
      }
    });
  }
  jacket.addEventListener('click', () => {
    showJacket = !showJacket;
    pressed(jacket, showJacket, 'is-on');
    updateStage(stage, view, showJacket);
  });
  byId('spot-prev').addEventListener('click', () => select((view.index + view.items.length - 1) % view.items.length));
  byId('spot-next').addEventListener('click', () => select((view.index + 1) % view.items.length));
  download.addEventListener('click', () => exportShelf(view, profile));
  window.addEventListener('popstate', restore);
  restore();
})();
