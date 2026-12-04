// 拾音（唱片内页评注与观演票根手账）逻辑：与 shelf.config.js 完全兼容
(() => {
  'use strict';

  const siteConfig = window.SITE_CONFIG || {};
  const shelfConfig = window.SHELF_CONFIG || {};
  const categories = shelfConfig.categories || {};
  const categoryKeys = Object.keys(categories).filter(
    key => Array.isArray(categories[key]?.items) && categories[key].items.length > 0
  );

  const FORMAT_LABELS = {
    cd: '实体 CD',
    'white-vinyl': '白胶 LP',
    'black-vinyl': '黑胶 LP',
    'color-vinyl': '彩胶 LP',
    tape: '磁带',
  };

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) {
      el.textContent = String(value);
    }
  };

  const siteName = siteConfig.name || 'HULAB';
  const shelfTitle = shelfConfig.title || '拾音';
  setText('shelf-title', shelfTitle);
  setText('shelf-subtitle', shelfConfig.subtitle);
  document.title = `${shelfTitle} · ${siteName}`;

  const summaryParts = categoryKeys.map(key => {
    const cat = categories[key];
    const cnt = Array.isArray(cat?.items) ? cat.items.length : 0;
    const unit = key === 'albums' ? '张' : key === 'tickets' ? '场' : '部';
    return `${cnt} ${unit}${cat?.cnLabel || key}`;
  });
  setText('shelf-summary', summaryParts.join('，'));

  const tabsEl = document.getElementById('shelf-tabs');
  const subfilterEl = document.getElementById('subfilter-bar');
  const searchInput = document.getElementById('shelf-filter');
  const linerSpread = document.getElementById('liner-spread');
  const catalogueEl = document.getElementById('shelf-catalogue');
  const liveStatusEl = document.getElementById('shelf-live-status');

  const params = new URLSearchParams(location.search);
  const initialKind = params.get('kind');
  let activeCategory = categoryKeys.includes(initialKind)
    ? initialKind
    : (categoryKeys.includes(shelfConfig.defaultCategory)
      ? shelfConfig.defaultCategory
      : (categoryKeys[0] || 'albums'));
  let activeSubFilter = 'all';
  let searchQuery = '';
  let selectedIndex = 0;
  let visibleItems = [];

  function itemFormats(item) {
    return Array.isArray(item?.formats) ? item.formats.filter(Boolean) : [];
  }

  function formatSummaryText(item) {
    const fmts = itemFormats(item);
    if (fmts.length === 0) return '';
    return fmts.map(f => FORMAT_LABELS[f] || f).join(' / ');
  }

  function getSubFilters(catKey) {
    const cat = categories[catKey];
    const items = Array.isArray(cat?.items) ? cat.items : [];
    if (cat?.filterMode === 'format') {
      const present = new Set();
      items.forEach(it => itemFormats(it).forEach(f => present.add(f)));
      const opts = [{ id: 'all', label: '全部载体' }];
      Object.keys(FORMAT_LABELS).forEach(fmt => {
        if (present.has(fmt)) opts.push({ id: fmt, label: FORMAT_LABELS[fmt] });
      });
      return opts;
    }
    if (cat?.filterMode === 'year') {
      const years = [...new Set(items.map(it => it.year).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
      if (years.length <= 1) return [];
      return [{ id: 'all', label: '全部年份' }, ...years.map(y => ({ id: y, label: `${y} 年` }))];
    }
    return [];
  }

  function computeVisibleItems() {
    const cat = categories[activeCategory];
    const raw = Array.isArray(cat?.items) ? cat.items : [];
    const q = searchQuery.trim().toLowerCase();

    return raw.filter(item => {
      if (activeSubFilter !== 'all') {
        if (cat?.filterMode === 'format' && !itemFormats(item).includes(activeSubFilter)) {
          return false;
        }
        if (cat?.filterMode === 'year' && String(item.year) !== activeSubFilter) {
          return false;
        }
      }
      if (!q) return true;
      const hay = [
        item.title,
        item.displayTitle,
        item.creator,
        item.year,
        item.edition,
        item.city,
        item.venue,
        item.note,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.textContent = '';

    categoryKeys.forEach(key => {
      const cat = categories[key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'chapter-tab';
      const isSelected = key === activeCategory;
      btn.setAttribute('aria-selected', String(isSelected));

      const name = document.createElement('span');
      name.textContent = cat.cnLabel || cat.label || key;

      const count = document.createElement('span');
      count.className = 'chapter-count';
      count.textContent = String(cat.items.length);

      btn.append(name, count);
      btn.addEventListener('click', () => {
        if (activeCategory === key) return;
        activeCategory = key;
        activeSubFilter = 'all';
        selectedIndex = 0;
        const url = new URL(location.href);
        url.searchParams.set('kind', key);
        history.replaceState({}, '', url);
        refreshAll();
      });
      tabsEl.appendChild(btn);
    });
  }

  function renderSubFilters() {
    if (!subfilterEl) return;
    subfilterEl.textContent = '';
    const opts = getSubFilters(activeCategory);
    if (opts.length <= 1) {
      subfilterEl.hidden = true;
      return;
    }
    subfilterEl.hidden = false;

    opts.forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = opt.id === activeSubFilter;
      btn.className = `subfilter-btn${active ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        activeSubFilter = opt.id;
        selectedIndex = 0;
        renderSubFilters();
        updateCatalogue();
      });
      subfilterEl.appendChild(btn);
    });
  }

  function updateLinerSpread() {
    if (!linerSpread) return;
    if (activeCategory === 'tickets' || visibleItems.length === 0) {
      linerSpread.hidden = true;
      return;
    }

    linerSpread.hidden = false;
    if (selectedIndex >= visibleItems.length) selectedIndex = 0;
    const item = visibleItems[selectedIndex];

    const coverImg = document.getElementById('liner-cover');
    if (coverImg && item.cover) {
      coverImg.src = item.cover;
      coverImg.alt = `${item.title} 封面`;
    }

    const discEl = document.getElementById('liner-disc');
    if (discEl) {
      const fmts = itemFormats(item);
      discEl.className = 'disc-peek';
      if (fmts.includes('white-vinyl')) {
        discEl.classList.add('is-white-vinyl');
      } else if (fmts.includes('black-vinyl') || fmts.includes('color-vinyl')) {
        discEl.classList.add('is-black-vinyl');
      } else {
        discEl.classList.add('is-cd');
      }
    }

    setText('liner-index', `No. ${String(selectedIndex + 1).padStart(2, '0')}`);
    setText('liner-year', item.year || '');

    const fmtBadge = document.getElementById('liner-format');
    const fmtText = formatSummaryText(item);
    if (fmtBadge) {
      fmtBadge.hidden = !fmtText;
      fmtBadge.textContent = fmtText;
    }

    setText('liner-title', item.title || '');
    setText('liner-creator', item.creator || '');

    const edEl = document.getElementById('liner-edition');
    if (edEl) {
      edEl.hidden = !item.edition;
      edEl.textContent = item.edition || '';
    }

    const noteEl = document.getElementById('liner-note');
    if (noteEl) {
      noteEl.hidden = !item.note;
      noteEl.textContent = item.note || '';
    }

    const prevBtn = document.getElementById('liner-prev');
    const nextBtn = document.getElementById('liner-next');
    if (prevBtn) prevBtn.disabled = visibleItems.length <= 1;
    if (nextBtn) nextBtn.disabled = visibleItems.length <= 1;
  }

  function renderRecordsCatalogue() {
    const grid = document.createElement('div');
    grid.className = 'records-grid';

    visibleItems.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `record-entry${idx === selectedIndex ? ' is-selected' : ''}`;
      btn.setAttribute('aria-label', `展读 ${item.title}（${item.creator || ''}）内页详情`);

      const mat = document.createElement('div');
      mat.className = 'record-mat';

      const coverWrap = document.createElement('div');
      coverWrap.className = 'record-cover-wrap';
      const img = document.createElement('img');
      img.src = item.cover || '';
      img.alt = '';
      img.width = 260;
      img.height = 260;
      img.loading = idx < 8 ? 'eager' : 'lazy';
      img.decoding = 'async';
      coverWrap.appendChild(img);
      mat.appendChild(coverWrap);

      const info = document.createElement('div');
      info.className = 'record-info';

      const top = document.createElement('div');
      top.className = 'record-meta-top';
      const yearSpan = document.createElement('span');
      yearSpan.textContent = item.year || '';
      const fmtSpan = document.createElement('span');
      fmtSpan.textContent = formatSummaryText(item);
      top.append(yearSpan, fmtSpan);

      const title = document.createElement('h3');
      title.className = 'record-title';
      title.textContent = item.title || '';

      const creator = document.createElement('p');
      creator.className = 'record-creator';
      creator.textContent = item.creator || '';

      info.append(top, title, creator);

      if (item.note) {
        const snippet = document.createElement('p');
        snippet.className = 'record-note-snippet';
        snippet.textContent = item.note;
        info.appendChild(snippet);
      }

      btn.append(mat, info);
      btn.addEventListener('click', () => {
        selectedIndex = idx;
        updateLinerSpread();
        grid.querySelectorAll('.record-entry').forEach((el, i) => {
          el.classList.toggle('is-selected', i === selectedIndex);
        });
        linerSpread?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      grid.appendChild(btn);
    });

    catalogueEl.appendChild(grid);
  }

  function renderTicketsCatalogue() {
    const list = document.createElement('div');
    list.className = 'tickets-list';

    visibleItems.forEach((item, idx) => {
      const article = document.createElement('article');
      article.className = 'ticket-sheet';

      if (item.cover) {
        const poster = document.createElement('div');
        poster.className = 'ticket-poster';
        const img = document.createElement('img');
        img.src = item.cover;
        img.alt = `${item.title || '演出'} 海报`;
        img.width = 240;
        img.height = 320;
        img.loading = idx < 4 ? 'eager' : 'lazy';
        img.decoding = 'async';
        poster.appendChild(img);
        article.appendChild(poster);
      }

      const stub = document.createElement('div');
      stub.className = 'ticket-stub-body';

      const topMeta = document.createElement('div');
      topMeta.className = 'ticket-top-meta';
      const dateCity = document.createElement('span');
      dateCity.textContent = [item.date, String(item.city || '').split(' ')[0]].filter(Boolean).join(' · ');
      topMeta.appendChild(dateCity);

      if (item.serial) {
        const serial = document.createElement('span');
        serial.className = 'ticket-serial';
        serial.textContent = item.serial;
        topMeta.appendChild(serial);
      }

      const mainInfo = document.createElement('div');
      mainInfo.className = 'ticket-main-info';

      const title = document.createElement('h2');
      title.className = 'ticket-title';
      title.textContent = item.title || item.displayTitle || '';

      const lineup = document.createElement('p');
      lineup.className = 'ticket-lineup';
      lineup.textContent = item.creator || '';

      const venue = document.createElement('p');
      venue.className = 'ticket-venue';
      venue.textContent = [item.venue, item.seat].filter(Boolean).join('，');

      mainInfo.append(title, lineup, venue);
      stub.append(topMeta, mainInfo);

      if (item.note) {
        const mem = document.createElement('p');
        mem.className = 'ticket-memory';
        mem.textContent = item.note;
        stub.appendChild(mem);
      }

      article.appendChild(stub);
      list.appendChild(article);
    });

    catalogueEl.appendChild(list);
  }

  function updateCatalogue() {
    if (!catalogueEl) return;
    visibleItems = computeVisibleItems();
    catalogueEl.textContent = '';

    if (liveStatusEl) {
      liveStatusEl.textContent = `当前筛选共 ${visibleItems.length} 项`;
    }

    if (visibleItems.length === 0) {
      if (linerSpread) linerSpread.hidden = true;
      const empty = document.createElement('p');
      empty.className = 'shelf-empty';
      empty.textContent = '没有找到匹配的藏品记录。';
      catalogueEl.appendChild(empty);
      return;
    }

    updateLinerSpread();

    if (activeCategory === 'tickets') {
      renderTicketsCatalogue();
    } else {
      renderRecordsCatalogue();
    }
  }

  function refreshAll() {
    renderTabs();
    renderSubFilters();
    updateCatalogue();
  }

  searchInput?.addEventListener('input', e => {
    searchQuery = e.target.value || '';
    selectedIndex = 0;
    updateCatalogue();
  });

  document.getElementById('liner-prev')?.addEventListener('click', () => {
    if (visibleItems.length <= 1) return;
    selectedIndex = (selectedIndex - 1 + visibleItems.length) % visibleItems.length;
    updateLinerSpread();
    catalogueEl?.querySelectorAll('.record-entry').forEach((el, i) => {
      el.classList.toggle('is-selected', i === selectedIndex);
    });
  });

  document.getElementById('liner-next')?.addEventListener('click', () => {
    if (visibleItems.length <= 1) return;
    selectedIndex = (selectedIndex + 1) % visibleItems.length;
    updateLinerSpread();
    catalogueEl?.querySelectorAll('.record-entry').forEach((el, i) => {
      el.classList.toggle('is-selected', i === selectedIndex);
    });
  });

  refreshAll();
})();
