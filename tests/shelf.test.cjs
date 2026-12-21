const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const root = resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const window = {};
for (const file of ['shelf.config.js', 'scripts/shelf/model.js']) {
  vm.runInNewContext(readFileSync(resolve(root, file), 'utf8'), { window, URLSearchParams }, { filename: file });
}
const { createLibrary, toParams } = window.HulabShelf;
const library = createLibrary(window.SHELF_CONFIG);

test('every configured item can be linked from home using its original position', () => {
  for (const kind of library.keys) {
    library.categories[kind].items.forEach((item, position) => {
      const view = library.view({ kind, item: String(position) });
      assert.equal(view.items[view.index], item, `${kind} ${item.title}`);
      assert.equal(toParams(view).get('item'), String(position));
    });
  }
});

test('every filter and look restores the same order and selection from the URL', () => {
  for (const kind of library.keys) {
    const { filters, looks } = library.view({ kind });
    for (const look of looks) {
      for (const filter of filters) {
        const view = library.view({ kind, look: look.id, filter: filter.id });
        assert.ok(view.items.length, `${kind} ${look.id} ${filter.id}`);
        view.index = view.items.length - 1;
        const restored = library.view(Object.fromEntries(toParams(view)));
        assert.equal(restored.look.id, view.look.id);
        assert.equal(restored.filter, view.filter);
        assert.equal(restored.index, view.index);
        assert.deepEqual(restored.items, view.items);
      }
    }
  }
});

test('backfilled tickets sort by date without changing existing links', () => {
  const festival = { date: '2023.09.16–17', year: '2023' };
  const winter = { date: '2023.12.23', year: '2023' };
  const summer = { date: '2025.07.24', year: '2025' };
  const items = [festival, summer, winter];
  const tickets = { ...library.categories.tickets, items };
  const { view } = createLibrary({ categories: { tickets } });
  assert.deepEqual(view({ kind: 'tickets' }).items, [summer, winter, festival]);
  const filtered = view({ kind: 'tickets', look: 'timeline', filter: '2023', item: '0' });
  assert.deepEqual(filtered.items, [winter, festival]);
  assert.equal(filtered.items[filtered.index], festival);
  assert.equal(toParams(filtered).get('item'), '0');
  assert.deepEqual(items, [festival, summer, winter]);
});

test('album views only show formats in the collection and support multiple editions', () => {
  const items = [{ formats: ['cd'] }, { formats: ['cd', 'white-vinyl'] }, { formats: ['black-vinyl'] }];
  const albums = { ...library.categories.albums, items };
  const { view } = createLibrary({ categories: { albums } });
  assert.equal(view({}).looks.some(look => look.id === 'tapes'), false);
  assert.deepEqual(view({ filter: 'cd' }).items, items.slice(0, 2));
  assert.deepEqual(view({ look: 'vinyl' }).items, items.slice(1));
  assert.deepEqual(view({ filter: 'all' }).items, items);
  const white = view({ look: 'cds', filter: 'white-vinyl' });
  assert.equal(white.look.id, 'vinyl');
  assert.equal(white.items.length, 1);
  assert.equal(toParams(white).get('item'), '1');
});

test('year and reading period use distinct fields and tolerate new years', () => {
  const items = [{ year: '1999', era: '2030' }, { year: '2004', era: 'all' }];
  const { view } = createLibrary({ categories: { books: { items }, tickets: { filterMode: 'year', items } } });
  assert.equal(view({ kind: 'books', filter: '2030' }).items[0], items[0]);
  assert.equal(view({ kind: 'books', filter: '2030' }).items.length, 1);
  assert.equal(view({ kind: 'tickets', filter: '2004' }).items[0], items[1]);
});

test('empty categories stay out of navigation and return when records are added', () => {
  const albums = { items: [{ title: 'Album' }] };
  const songs = { items: [] };
  const config = { categories: { albums, songs } };
  const empty = createLibrary(config);
  assert.deepEqual([...empty.keys], ['albums']);
  assert.equal(empty.total, 1);
  assert.equal(empty.view({ kind: 'songs' }).kind, 'albums');
  songs.items.push({ title: 'Song' });
  const filled = createLibrary(config);
  assert.deepEqual([...filled.keys], ['albums', 'songs']);
  assert.equal(filled.total, 2);
  assert.equal(filled.view({ kind: 'songs' }).items[0], songs.items[0]);
});

test('empty results, malformed URLs, search and an empty collection are safe', () => {
  const { view } = createLibrary({ categories: { tickets: { items: [{ venue: 'Modern Sky', title: 'Live' }] } } });
  assert.equal(view({ kind: '__proto__', look: 'valueOf', item: 'NaN' }).kind, 'tickets');
  const empty = view({ q: 'missing' });
  assert.equal(empty.items.length, 0);
  assert.equal(toParams(empty).has('item'), false);
  assert.equal(view({ q: ' SKY ' }).items[0].title, 'Live');
  assert.equal(createLibrary({}).view({}), null);
});
