// Optional browser checks for the same file:// entry point as a double-click.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const home = pathToFileURL(path.join(root, 'index.html')).href;

// Inspect the actual drawing calls without adding a test API to the homepage.
function watchPortrait() {
  const ink = window.ink = { frames: 0, draws: 0, cells: [] };
  const proto = CanvasRenderingContext2D.prototype;
  const { clearRect, fillText } = proto;
  proto.clearRect = function (...args) {
    if (this.canvas.id === 'portrait-light') {
      ink.frames++;
      ink.cells = [];
    }
    return clearRect.apply(this, args);
  };
  proto.fillText = function (...args) {
    if (this.canvas.id === 'portrait-light') {
      if (!/^[x1a0hu]$/.test(args[0])) throw new Error('Unexpected light character: ' + args[0]);
      ink.draws++;
      ink.cells.push([...args, parseFloat(this.font)]);
    }
    return fillText.apply(this, args);
  };
}

async function openHome(page) {
  await page.goto(home);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector('#portrait-light:visible');
  return page.locator('.portrait img').evaluate(node => {
    const rect = node.getBoundingClientRect();
    return [rect.left + rect.width * .49, rect.top + rect.height * .38];
  });
}

// Computed font-family alone can't detect a missing Chinese glyph falling back to a system font.
async function checkPixelFonts(session) {
  const { root } = await session.send('DOM.getDocument');
  const { nodeIds } = await session.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'body *' });
  const usage = await Promise.all(nodeIds.map(nodeId => session.send('CSS.getPlatformFontsForNode', { nodeId })));
  const families = usage.flatMap(({ fonts }) => fonts.map(font => font.familyName));
  assert.deepEqual(new Set(families), new Set(['Geist Pixel Grid', 'Unifont']));
}

async function pixels(page, point) {
  return page.locator('#portrait-light').evaluate((canvas, point) => {
    const ctx = canvas.getContext('2d');
    const scale = canvas.width / canvas.clientWidth;
    const area = point ? [point[0] * scale - 4, point[1] * scale - 4, 8, 8] : [0, 0, canvas.width, canvas.height];
    return new Uint32Array(ctx.getImageData(...area).data.buffer).some(Boolean);
  }, point);
}

async function lit(page, point) {
  await page.waitForFunction(([px, py]) => window.ink.cells.some(([, x, y]) =>
    Math.hypot(px - x, py - y) < 24), point);
  assert.ok(await pixels(page, point), 'Missing light at ' + point);
}

async function idle(page) {
  await page.waitForFunction(() => !window.ink.cells.length);
  // Allow the last trace of light to fade after the faintest character disappears.
  await page.waitForTimeout(120);
  const frames = await page.evaluate(() => window.ink.frames);
  assert.equal(await pixels(page), false, 'The whole light layer should be transparent');
  assert.equal(await page.locator('#site-title').evaluate(el => getComputedStyle(el).maskImage), 'none');
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => window.ink.frames), frames, 'Painting continued while idle');
}

async function checkHeading(page, touch = false) {
  await openHome(page);
  const heading = page.locator('#site-title');
  const original = await heading.textContent();
  const lines = await heading.locator(':scope > span:not(.sr-only)').evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON()));
  const [code, records, shows] = lines;
  const start = [code.left + code.width * .2, code.top + code.height / 2];
  const end = [shows.right - shows.width * .2, shows.top + shows.height / 2];
  const inLine = (line, cells) => cells.filter(([, x, y]) =>
    x >= line.left && x < line.right && y >= line.top && y < line.bottom);
  await page.mouse.move(...start);
  assert.equal(await page.evaluate(() => window.ink.draws), 0, 'Hover should leave letters intact');
  if (touch) await page.touchscreen.tap(...start);
  else await page.mouse.down();
  await lit(page, start);
  const first = await page.evaluate(() => window.ink.cells);
  const strokes = inLine(code, first);
  assert.ok(strokes.length > 20 && strokes.every(([, , , size]) => size < code.height / 4),
    'Expected fine ASCII along the letter strokes');
  assert.deepEqual(new Set(strokes.map(([char]) => char)), new Set('x1a0hu'));
  assert.equal(inLine(shows, first).some(([, x]) => x > shows.right - shows.width * .1), false,
    'Light leaked to distant letters');
  assert.notEqual(await heading.evaluate(el => getComputedStyle(el).maskImage), 'none');
  if (!touch) {
    await page.waitForFunction(before => window.ink.cells.some(([char, x, y]) =>
      before.some(([prev, a, b]) => x === a && y === b && prev !== char)), strokes);
    await page.mouse.move(...end, { steps: 8 });
    await page.mouse.up();
    await lit(page, end);
    const trail = await page.evaluate(() => window.ink.cells);
    for (const line of [records, shows]) assert.ok(inLine(line, trail).length > 20, 'Missing ASCII on drag');
  }
  await idle(page);
  assert.equal(await heading.textContent(), original);
  assert.equal(await page.evaluate(() => scrollY), 0);
  console.log(touch ? 'Touch' : 'Mouse', 'heading strokes, local light and restoration OK');
}

async function checkLayout(page, session, width, height) {
  await page.setViewportSize({ width, height });
  const face = await openHome(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    document.documentElement.scrollHeight <= innerHeight));
  assert.ok(await page.evaluate(() => document.fonts.check('500 40px "Geist Pixel Grid"')));
  assert.equal(await page.locator('#collection:visible, .site-footer:visible, .hero-tools, #collection img').count(), 0);
  assert.equal(await page.locator('.github').getAttribute('href'), await page.evaluate(() => window.SITE_CONFIG.github));
  const cursor = () => page.locator('#portrait-light').evaluate(canvas => getComputedStyle(canvas).cursor);
  await page.mouse.move(...face);
  await page.mouse.wheel(0, height);
  await idle(page);
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.equal(await cursor(), 'default');
  assert.equal(await page.evaluate(() => window.ink.draws), 0, 'Loading or hovering lit the portrait');
  await page.mouse.down();
  assert.equal(await cursor(), 'default');
  await lit(page, face);
  await page.mouse.up();
  if (await page.locator('#menu').isVisible()) await page.click('#menu');
  await page.click('#primary-nav [href$="about.html"]');
  await page.waitForSelector('dialog.panel[open]');
  await checkPixelFonts(session);
  assert.equal(await pixels(page), false, 'Opening a dialog should clear light immediately');
  await idle(page);
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(() => document.activeElement.matches('#menu, [href$="about.html"]')));
  await page.locator('.portrait-action').press('Enter');
  await lit(page, face);
  await page.click('.explore');
  await page.waitForSelector('#collection:visible');
  await checkPixelFonts(session);
  assert.equal(page.url(), home + '#collection');
  assert.ok(await page.locator('.hero').isHidden());
  const titles = await page.evaluate(() => window.SHELF_CONFIG.categories.albums.items.map(item => item.title));
  assert.deepEqual(await page.locator('.record-title').allTextContents(), titles);
  assert.equal(await page.locator('.shows li').count(),
    await page.evaluate(() => window.SHELF_CONFIG.categories.tickets.items.length));
  const labels = await page.locator('#directory a').allTextContents();
  assert.deepEqual(labels.map(label => label.trim()), await page.evaluate(() =>
    Object.values(window.SHELF_CONFIG.categories).filter(group => group.items.length).map(group => group.cnLabel)));
  await page.goBack();
  await page.waitForSelector('.hero:visible');
  await idle(page);
  assert.ok(await page.evaluate(() => document.activeElement.matches('.explore') && scrollY === 0));
  await page.goForward();
  await page.waitForSelector('#collection:visible');
  await page.reload();
  await page.click('.return-home');
  await page.waitForSelector('#portrait-light:visible');
  await page.mouse.click(...face);
  await lit(page, face);
  await page.click('.explore');
  await page.waitForSelector('#collection:visible');
  assert.equal(await page.locator('.record-title').count(), titles.length);
  await page.click('#reel-stage .more');
  await page.waitForLoadState('domcontentloaded');
  assert.equal(await page.locator('#titles li').count(), titles.length);
  console.log(width + 'x' + height, 'single screen, cursor, keyboard, dialog, collection history and records OK');
}

async function checkLights(page) {
  const face = await openHome(page);
  const left = [490, 570], right = [1060, 220];
  await page.click('#toggle-theme');
  await page.mouse.click(...left, { button: 'right' });
  assert.equal(await page.evaluate(() => window.ink.draws), 0);
  await page.mouse.click(...left);
  await lit(page, left);
  assert.equal(await pixels(page, right), false);
  const first = await page.evaluate(() => window.ink.cells);
  assert.deepEqual(new Set(first.map(([char]) => char)), new Set('x1a0hu'));
  await page.waitForFunction(before => window.ink.cells.some(([char, x, y]) =>
    before.some(([prev, a, b]) => a === x && b === y && prev !== char)), first);
  await page.mouse.click(...right);
  await lit(page, right);
  await lit(page, left);
  await idle(page);
  await page.mouse.move(...left);
  await page.mouse.down();
  await page.mouse.move(1010, 570);
  await lit(page, [750, 570]);
  await lit(page, [1010, 570]);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  assert.equal(await pixels(page), false, 'Blur should cancel a held pointer');
  await idle(page);
  console.log('Independent clicks, evolving glyphs, fade to idle, drag trail and blur OK');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.portrait-action').press('Space');
  await lit(page, face);
  const amp = await page.locator('#site-title .ampersand').boundingBox();
  const point = [amp.x + amp.width / 2, amp.y + amp.height / 2];
  await page.mouse.click(...point);
  await lit(page, point);
  assert.notEqual(await page.locator('#site-title').evaluate(el => getComputedStyle(el).maskImage), 'none');
  const still = await page.evaluate(() => window.ink.frames);
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.ink.frames), still, 'Reduced motion should show one frame');
  await idle(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await idle(page);
  await page.mouse.click(...face);
  await lit(page, face);
  await page.waitForFunction(previous => window.ink.frames > previous, await page.evaluate(() => window.ink.frames));
  console.log('Reduced motion, static click and live preference changes OK');
}

async function checkTouch(page) {
  const session = await page.context().newCDPSession(page);
  const touch = (type, x, y) => session.send('Input.dispatchTouchEvent', {
    type, touchPoints: x == null ? [] : [{ x, y }],
  });
  const face = await openHome(page);
  await page.touchscreen.tap(...face);
  await lit(page, face);
  await idle(page);
  await touch('touchStart', 70, 230);
  await touch('touchMove', 300, 230);
  await lit(page, [300, 230]);
  await lit(page, [155, 230]);
  await touch('touchCancel');
  assert.equal(await pixels(page), false, 'Cancelled touches should clear their trail');
  await idle(page);
  await touch('touchStart', 110, 260);
  await touch('touchMove', 115, 263);
  await lit(page, [110, 260]);
  await touch('touchEnd');
  await idle(page);
  await touch('touchStart', 190, 320);
  await touch('touchMove', 191, 250);
  await touch('touchMove', 192, 125);
  await touch('touchEnd');
  await lit(page, [192, 125]);
  assert.ok(await page.evaluate(() => scrollY === 0 && document.getElementById('collection').hidden));
  await page.tap('.explore');
  await page.waitForSelector('#collection:visible');
  await touch('touchStart', 180, 660);
  await touch('touchMove', 180, 480);
  await touch('touchMove', 180, 290);
  await touch('touchEnd');
  await page.waitForFunction(() => scrollY > 40);
  console.log('Touch tap, both drag directions, cancel and separate collection scrolling OK');
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const errors = [];
    async function newPage(options) {
      const page = await browser.newPage(options);
      page.setDefaultTimeout(6000);
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await page.addInitScript(watchPortrait);
      return page;
    }
    const page = await newPage();
    // Attach before navigation so Chromium doesn't try to re-fetch a file:// document.
    const session = await page.context().newCDPSession(page);
    await session.send('DOM.enable');
    await session.send('CSS.enable');
    for (const [width, height] of [[320, 568], [390, 844], [667, 375], [768, 1024], [1440, 900]]) {
      await checkLayout(page, session, width, height);
    }
    await session.detach();
    await checkHeading(page);
    await checkLights(page);
    const mobile = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await checkHeading(mobile, true);
    await checkTouch(mobile);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
