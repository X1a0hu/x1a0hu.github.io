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

for (const page of ['index.html', 'shelf.html', 'diary.html', 'notes.html', 'about.html', '404.html']) {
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

test('the diary has a dedicated page and the old notes link redirects there', () => {
  const home = read('index.html');
  const legacy = read('notes.html');
  assert.match(home, /<a href="\.\/diary\.html">日记/);
  assert.doesNotMatch(home, /notes\.html|(?:notes|diary)-content|笔记/);
  assert.match(legacy, /http-equiv="refresh" content="0; url=\.\/diary\.html"/);
  assert.match(legacy, /<a href="\.\/diary\.html">/);
  assert.doesNotMatch(legacy, /<script|data-profile/);
  assert.match(read('diary.html'), /data-page="diary"/);
});

test('home starts on the portrait with no bottom bar or visible collection', () => {
  const home = read('index.html');
  assert.match(home, /<a href="\.\/shelf\.html[^" ]*" class="explore">浏览收藏/);
  assert.match(home, /id="collection" hidden/);
  assert.match(home, /<footer[^>]*hidden/);
  assert.doesNotMatch(home, /hero-tools|light-trigger|代码项目|点击或拖动|class="totals"|id="darkroom"/);
  assert.doesNotMatch(read('styles/home.css'), /cursor:\s*crosshair/);
});

test('profile and shelf configuration have valid defaults and local artwork', () => {
  const window = {};
  for (const filename of ['site.config.js', 'shelf.config.js']) {
    vm.runInNewContext(read(filename), { window }, { filename });
  }
  const profile = window.SITE_CONFIG;
  assert.ok(profile.name.trim());
  assert.ok(!Object.hasOwn(profile, 'notes') && !Object.hasOwn(profile, 'diary'));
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
