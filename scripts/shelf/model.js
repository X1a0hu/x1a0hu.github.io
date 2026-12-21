// Classic scripts keep the shelf usable from file:// as well as GitHub Pages.
(() => {
  'use strict';

  const formats = {
    cd: 'CD',
    'black-vinyl': '黑胶',
    'white-vinyl': '白胶',
    'color-vinyl': '彩胶',
    tape: '磁带',
  };
  const itemFormats = item => Array.isArray(item.formats) ? item.formats : [];
  const matchesLook = (item, look) => !look.requiresFormats?.length ||
    look.requiresFormats.some(format => itemFormats(item).includes(format));

  function filtersFor(category) {
    const filters = [{ id: 'all', label: '全部' }];
    if (category.filterMode === 'format') {
      for (const [id, label] of Object.entries(formats)) {
        const count = category.items.filter(item => itemFormats(item).includes(id)).length;
        if (count) filters.push({ id, label: `${label} ${count}` });
      }
    } else {
      const key = category.filterMode === 'year' ? 'year' : 'era';
      const years = new Set(category.items.map(item => String(item[key] || '')));
      years.delete('');
      years.delete('all');
      for (const id of [...years].sort().reverse()) filters.push({ id, label: id });
    }
    return filters;
  }

  function looksFor(category) {
    const looks = [];
    for (const look of category.looks || []) {
      const compatible = category.items.filter(item => matchesLook(item, look));
      if (!compatible.length) continue;
      const available = look.requiresFormats?.filter(format =>
        compatible.some(item => itemFormats(item).includes(format))) || [];
      const label = look.id === 'vinyl' && available.length
        ? available.map(id => formats[id] || id).join(' / ')
        : look.label;
      looks.push({ ...look, label, count: compatible.length, available });
    }
    return looks.length ? looks : [{ id: 'covers', label: '封面', count: category.items.length, available: [] }];
  }

  function matchesQuery(item, query) {
    if (!query) return true;
    return [
      item.title, item.creator, item.subtitle, item.displayTitle, item.displaySub,
      item.year, item.date, item.edition, item.city, item.venue, item.seat, item.serial,
      item.note, ...itemFormats(item).flatMap(id => [id, formats[id]]),
    ].some(value => value && String(value).toLowerCase().includes(query));
  }

  // A format selection and a physical view are two ways to choose the same shelf.
  // A single-format view always reflects that choice in the filter buttons.
  function resolveLook(category, looks, requestedLook, filter, item) {
    const fallback = looks.find(option => option.id === category.defaultLook) || looks[0];
    const chosen = looks.find(option => option.id === requestedLook);
    if (category.filterMode !== 'format') return chosen || fallback;

    const covers = looks.find(option => option.id === 'covers');
    if (filter && filter !== 'all') {
      if (chosen?.available.includes(filter)) return chosen;
      return looks.find(option => option.available.includes(filter)) || covers || fallback;
    }
    if (chosen) return chosen;
    return (item || filter === 'all') && covers ? covers : fallback;
  }

  function createLibrary(config) {
    const categories = config.categories || {};
    const keys = Object.keys(categories).filter(key =>
      Array.isArray(categories[key]?.items) && categories[key].items.length);
    const defaultKind = keys.includes(config.defaultCategory) ? config.defaultCategory : keys[0];
    const total = keys.reduce((count, key) => count + categories[key].items.length, 0);

    function view(request) {
      const kind = keys.includes(request.kind) ? request.kind : defaultKind;
      if (!kind) return null;
      const category = categories[kind];
      const filters = filtersFor(category);
      const looks = looksFor(category);
      const target = /^\d+$/.test(request.item) ? category.items[Number(request.item)] : null;
      const wanted = filters.find(option => option.id === request.filter)?.id;
      const look = resolveLook(category, looks, request.look, wanted, target);
      const filter = look.available.length === 1 ? look.available[0] : wanted || 'all';
      const query = (request.q || '').trim().toLowerCase();
      const items = category.items.filter(item => {
        if (!matchesLook(item, look) || !matchesQuery(item, query)) return false;
        if (filter === 'all') return true;
        if (category.filterMode === 'format') return itemFormats(item).includes(filter);
        return String(category.filterMode === 'year' ? item.year : item.era) === filter;
      });
      // Only sort the filtered copy. Existing ticket links use the original config indices.
      if (kind === 'tickets') items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const index = Math.max(0, items.indexOf(target));
      return { kind, category, filters, looks, look, filter, q: request.q || '', items, index };
    }

    return { categories, keys, total, view };
  }

  // URL indices always use config order, even when the visible list is filtered.
  function toParams(view) {
    const params = new URLSearchParams({ kind: view.kind, look: view.look.id });
    if (view.filter !== 'all') params.set('filter', view.filter);
    if (view.q) params.set('q', view.q);
    if (view.items.length) params.set('item', view.category.items.indexOf(view.items[view.index]));
    return params;
  }

  window.HulabShelf = { formats, itemFormats, createLibrary, toParams };
})();
