(() => {
  'use strict';
  const labels = { cd: 'CD', 'white-vinyl': '白胶', 'black-vinyl': '黑胶', 'color-vinyl': '彩胶', ticket: '票根' };
  const list = [];
  const { albums, tickets } = window.SHELF_CONFIG.categories;
  function add(item, index, format) {
    const kind = format === 'ticket' ? 'tickets' : 'albums';
    const params = new URLSearchParams({ kind, item: index, format });
    list.push({ item, index, kind, format, label: labels[format], url: `./objects.html?${params}` });
  }
  albums?.items.forEach((item, index) => {
    for (const format of item.formats || []) {
      if (format === 'cd' || (format.endsWith('-vinyl') && labels[format])) add(item, index, format);
    }
  });
  tickets?.items.forEach((item, index) => add(item, index, 'ticket'));
  window.HulabCatalog = list;
})();
