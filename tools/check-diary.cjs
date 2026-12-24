// Optional Playwright check. Serve only the staged files in an isolated context,
// substituting an ephemeral key fingerprint without reading the owner's key.
const assert = require('node:assert/strict');
const { randomBytes, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const origin = 'https://hulab.invalid';
const key = randomBytes(32);
const fingerprint = createHash('sha256').update(key).digest('hex');
const secret = '临时测试内容 ' + randomBytes(16).toString('hex');
const storageKey = 'hulab.diary.v1';
const unlock = async page => {
  await page.setInputFiles('#key-file', {
    name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from(key.toString('hex')),
  });
  await page.waitForSelector('#entry:visible');
};

async function check(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const errors = [];
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || request.method() !== 'GET' || url.search.includes(secret)) {
      errors.push('Unexpected network request');
      return route.abort();
    }
    const file = path.join(root, url.pathname);
    if (url.pathname === '/scripts/diary-vault.js') {
      const body = readFileSync(file, 'utf8').replace(/[a-f0-9]{64}/, fingerprint);
      return route.fulfill({ body, contentType: 'application/javascript' });
    }
    return route.fulfill({ path: file });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.clock.install();
  await page.goto(origin + '/index.html');
  await page.click('#menu');
  await page.click('#primary-nav [href$="diary.html"]');
  await page.waitForSelector('#unlock:visible');
  assert.equal(await page.isVisible('#entry'), false);
  await page.fill('#unlock-code', '0'.repeat(64));
  await page.press('#unlock-code', 'Enter');
  await page.waitForSelector('#gate-status:not(:empty)');
  assert.equal(await page.isVisible('#entry'), false);
  assert.equal(await page.inputValue('#unlock-code'), '');
  await unlock(page);
  assert.equal(await page.inputValue('#key-file'), '');
  await page.fill('#entry', secret);
  await page.waitForSelector('#save-status:text("已加密保存")');
  const read = () => page.evaluate(name => localStorage.getItem(name), storageKey);
  const saved = await read();
  assert.ok(JSON.parse(saved).ciphertext);
  assert.ok(!saved.includes(secret) && !saved.includes(key.toString('hex')));
  const download = page.waitForEvent('download');
  await page.click('#export');
  const file = await (await download).path();
  assert.ok(!readFileSync(file, 'utf8').includes(secret));
  await page.click('#lock');
  assert.equal(await page.inputValue('#entry'), '');
  assert.equal(await page.locator('#history option').count(), 0);
  await page.reload();
  assert.equal(await page.isVisible('#entry'), false);
  await page.fill('#unlock-code', key.toString('hex'));
  await page.press('#unlock-code', 'Enter');
  await page.waitForSelector('#entry:visible');
  assert.equal(await page.inputValue('#entry'), secret);
  await page.clock.fastForward(301000);
  await page.waitForSelector('#unlock:visible');
  assert.equal(await page.inputValue('#entry'), '');

  await page.evaluate(name => localStorage.removeItem(name), storageKey);
  await page.goto(origin + '/notes.html');
  await page.waitForURL('**/diary.html');
  await unlock(page);
  assert.equal(await page.inputValue('#entry'), '');
  await page.setInputFiles('#backup-file', file);
  await page.waitForSelector('#save-status:text("已加密保存")');
  assert.equal(await page.inputValue('#entry'), secret);
  const restored = await read();
  await page.setInputFiles('#backup-file', {
    name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}'),
  });
  await page.waitForSelector('#save-status[data-error]');
  assert.equal(await page.inputValue('#entry'), secret);
  assert.equal(await read(), restored);
  const other = await context.newPage();
  await other.goto(origin + '/diary.html');
  await unlock(other);
  await other.fill('#entry', 'newer version');
  await other.waitForSelector('#save-status:text("已加密保存")');
  const newer = await read();
  assert.notEqual(newer, restored);
  await page.fill('#entry', 'unsaved edit');
  await page.waitForSelector('#save-status:text("未保存")');
  assert.equal(await read(), newer);
  await page.click('#lock');
  await unlock(page);
  assert.equal(await page.inputValue('#entry'), 'unsaved edit');
  assert.equal(await read(), newer);
  await page.close();
  await other.goto(origin + '/about.html');
  await other.goBack();
  await other.waitForSelector('#unlock:visible');
  assert.equal(await other.inputValue('#entry'), '');
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Navigation, locked access, encrypted save, idle lock, backup, restore, stale tab and Back OK');
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try { await check(browser); } finally { await browser.close(); }
})();
