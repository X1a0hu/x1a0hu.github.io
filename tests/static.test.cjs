const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// In CI, validate the files that will actually be uploaded to Pages.
const root = path.resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const origin = 'https://hulab.invalid';
const read = file => readFileSync(path.join(root, file), 'utf8');

function checkReference(source, value, checked) {
  const url = new URL(value, new URL(source, origin));
  if (url.origin !== origin) return;
  const file = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const stat = statSync(path.join(root, file), { throwIfNoEntry: false });
  assert.ok(stat?.isFile() && stat.size, `${source} links to missing or empty ${value}`);

  if (checked.has(file)) return;
  checked.add(file);
  if (file.endsWith('.js')) new vm.Script(read(file), { filename: file });
  if (file.endsWith('.css')) {
    // Consume quoted data URIs in full, including SVGs that contain url(#filter).
    const references = /(?:url\(\s*|@import\s+(?!url\())(?:"([^"]*)"|'([^']*)'|([^\s)]+))/gi;
    for (const [, double, single, bare] of read(file).matchAll(references)) {
      checkReference(file, double ?? single ?? bare, checked);
    }
  }
}

for (const page of ['index.html', 'shelf.html', 'objects.html', 'notes.html', 'about.html', '404.html']) {
  test(`${page} has all local scripts, styles, links and images`, () => {
    const html = read(page);
    assert.match(html, /<title>.+<\/title>/i);
    const checked = new Set();
    for (const [, link] of html.matchAll(/\s(?:src|href|poster)=["']([^"']+)["']/gi)) {
      checkReference(page, link, checked);
    }
    for (const [, srcset] of html.matchAll(/\ssrcset=["']([^"']+)["']/gi)) {
      for (const entry of srcset.split(',')) checkReference(page, entry.trim().split(/\s+/)[0], checked);
    }
  });
}

test('the home page links to the profile and keeps the portrait control text-only', () => {
  const home = read('index.html');
  const window = {};
  vm.runInNewContext(read('site.config.js'), { window });
  const project = home.match(/<a href="([^"]+)" data-link="github"/);
  assert.equal(project?.[1], window.SITE_CONFIG.github);
  assert.equal(new URL(project[1]).search, '');
  assert.match(home, /<button[^>]+id="light-trigger"[^>]*>[^<]*点亮字符\s*<\/button>/);
  assert.doesNotMatch(home, /class="totals"|id="darkroom"|href="\.\/objects\.html"/);
});

test('every physical edition has a unique model link and matching offline artwork', () => {
  const window = {};
  for (const filename of ['shelf.config.js', 'scripts/objects/catalog.js', 'assets/offline-art.js']) {
    vm.runInNewContext(read(filename), { window, URLSearchParams }, { filename });
  }
  const { albums, tickets } = window.SHELF_CONFIG.categories;
  const catalog = window.HulabCatalog;
  const links = new Set(catalog.map(entry => entry.url));
  assert.equal(links.size, catalog.length);
  const editions = albums.items.flatMap(item => item.formats.filter(f => f === 'cd' || f.endsWith('-vinyl')));
  assert.deepEqual(Array.from(catalog, entry => entry.format), [...editions, ...tickets.items.map(() => 'ticket')]);
  for (const { url, item, format } of catalog) {
    const { pathname, searchParams } = new URL(url, origin);
    assert.equal(pathname, '/objects.html');
    const category = window.SHELF_CONFIG.categories[searchParams.get('kind')];
    assert.equal(category.items[searchParams.get('item')], item);
    assert.equal(searchParams.get('format'), format);
    if (format === 'cd') assert.ok([1, 2, 3].includes(item.discCount ?? 1), item.title);
    const src = item.cover || item.photo;
    if (!src?.startsWith('./')) continue;
    const encoded = window.HulabArt[src]?.split(',')[1];
    assert.ok(encoded && encoded === readFileSync(path.join(root, src), 'base64'), `Rebuild offline artwork for ${src}`);
  }
});

test('profile and shelf configuration have valid defaults and local artwork', () => {
  const window = {};
  for (const filename of ['site.config.js', 'shelf.config.js']) {
    vm.runInNewContext(read(filename), { window }, { filename });
  }
  const profile = window.SITE_CONFIG;
  assert.ok(profile.name.trim());
  for (const key of ['github', 'source']) assert.equal(new URL(profile[key]).protocol, 'https:');

  const { categories, defaultCategory } = window.SHELF_CONFIG;
  assert.ok(Object.hasOwn(categories, defaultCategory), `Unknown default category ${defaultCategory}`);
  const checked = new Set();
  for (const [kind, category] of Object.entries(categories)) {
    const looks = new Set(category.looks.map(look => look.id));
    assert.equal(looks.size, category.looks.length, `Duplicate view in ${kind}`);
    assert.ok(looks.has(category.defaultLook), `Unknown default view in ${kind}`);
    for (const item of category.items) {
      assert.ok(item.title.trim(), `Missing title in ${kind}`);
      for (const image of [item.cover, item.photo]) {
        if (image) checkReference('shelf.config.js', image, checked);
      }
    }
  }
});
