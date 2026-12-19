// Optional browser checks for the same file:// entry point as a double-click.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const home = pathToFileURL(path.join(root, 'index.html')).href;

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const portrait = page.locator('.portrait img');
    const pose = () => portrait.evaluate(node => node.style.transform);
    const moving = async () => page.waitForFunction(previous =>
      document.querySelector('.portrait img').style.transform !== previous, await pose());
    async function still() {
      // Give intersection and resize observers a frame to settle.
      await page.waitForTimeout(100);
      const previous = await pose();
      await page.waitForTimeout(160);
      assert.equal(await pose(), previous, 'Portrait should be idle');
    }

    for (const [width, height] of [[320, 568], [390, 844], [667, 375], [768, 1024], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto(home);
      await page.evaluate(() => document.fonts.ready);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await page.evaluate(() => document.fonts.check('500 40px "Geist Pixel Grid"')));
      const counts = await page.evaluate(() => {
        const { albums, tickets, ...rest } = window.SHELF_CONFIG.categories;
        return [albums.items.length, tickets.items.length,
          [albums, tickets, ...Object.values(rest)].reduce((n, group) => n + group.items.length, 0)];
      });
      assert.deepEqual((await page.locator('.totals strong').allTextContents()).map(Number), counts);
      await moving();
      await page.click('#toggle-motion');
      assert.equal(await page.locator('#toggle-motion svg:visible').count(), 1);
      await still();
      await page.click('#toggle-motion');
      await moving();
      const mobile = await page.locator('#menu').isVisible();
      if (mobile) await page.click('#menu');
      await page.click('#primary-nav [href$="about.html"]');
      await page.waitForSelector('dialog.panel[open]');
      await still();
      await page.keyboard.press('Escape');
      await moving();
      assert.ok(await page.evaluate(() => document.activeElement.matches('#menu, [href$="about.html"]')));
      await page.click('.explore');
      await page.waitForFunction(() => document.getElementById('spaces').getBoundingClientRect().top < 20);
      await still();
      await page.click('#reel-stage .more');
      await page.waitForLoadState('domcontentloaded');
      assert.equal(await page.locator('#titles li').count(), counts[0]);
      console.log(width + 'x' + height, 'layout, totals, motion, dialog and all records OK');
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(home);
    await page.waitForSelector('.portrait.ready', { state: 'attached' });
    await still();
    assert.equal(await page.locator('#open-darkroom:visible, #toggle-motion:visible').count(), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await moving();
    assert.deepEqual(errors, []);
    console.log('Reduced motion and live preference changes OK');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
