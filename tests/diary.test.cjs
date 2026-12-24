const assert = require('node:assert/strict');
const { createHash, randomBytes, webcrypto } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// Test the staged browser script with a temporary owner, entirely in memory.
const root = path.resolve(__dirname, '..', process.env.HULAB_SITE_ROOT || '.');
const filename = path.join(root, 'scripts/diary-vault.js');
const raw = randomBytes(32);
const code = raw.toString('hex');
const fingerprint = createHash('sha256').update(raw).digest('hex');
const source = readFileSync(filename, 'utf8').replace(
  /const fingerprint = '[a-f0-9]{64}'/,
  "const fingerprint = '" + fingerprint + "'",
);
const window = {};
vm.runInNewContext(source, { window, crypto: webcrypto, TextEncoder, TextDecoder, atob, btoa }, { filename });
const { unlock, seal, open, validDate } = window.DiaryVault;

test('only the configured key unlocks the diary and the AES key is not extractable', async () => {
  for (const invalid of ['', 'z'.repeat(64), code.slice(1), randomBytes(32).toString('hex')]) {
    await assert.rejects(unlock(invalid), /Invalid key/);
  }
  const key = await unlock(code.toUpperCase() + '\n');
  assert.equal(key.extractable, false);
  assert.equal(key.algorithm.name, 'AES-GCM');
  assert.equal(key.algorithm.length, 256);
});

test('backups encrypt dates and text together with a fresh IV on every save', async () => {
  const key = await unlock(code);
  const entries = { '2024-02-29': '雨后 🌧\n'.repeat(1000), '2026-12-25': '私人日记' };
  const saved = await seal(key, entries);
  const first = JSON.parse(saved);
  const second = JSON.parse(await seal(key, entries));
  assert.deepEqual(Object.keys(first).sort(), ['ciphertext', 'iv', 'version']);
  assert.doesNotMatch(saved, /2024-02-29|2026-12-25|雨后|私人日记/);
  assert.ok(!saved.includes(code));
  assert.equal(Buffer.from(first.iv, 'base64').length, 12);
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ciphertext, second.ciphertext);
  assert.deepEqual({ ...await open(await unlock(code), saved) }, entries);
});

test('invalid or tampered backups cannot be opened', async () => {
  const key = await unlock(code);
  const saved = JSON.parse(await seal(key, {}));
  for (const field of ['iv', 'ciphertext']) {
    const bytes = Buffer.from(saved[field], 'base64');
    bytes[0] ^= 1;
    await assert.rejects(open(key, JSON.stringify({ ...saved, [field]: bytes.toString('base64') })));
  }
  await assert.rejects(open(key, 'bad JSON'));
  for (const invalid of [{}, { ...saved, version: 2 }, { ...saved, iv: 'AA==' }, { ...saved, ciphertext: null }]) {
    await assert.rejects(open(key, JSON.stringify(invalid)), /Invalid backup/);
  }
});

test('even authenticated backups must contain real calendar dates and string entries', async () => {
  const key = await unlock(code);
  assert.equal(validDate('2000-02-29'), true);
  for (const day of ['0000-01-01', '1900-02-29', '2026-04-31', '2026-13-01', '2026-1-1', '__proto__']) {
    assert.equal(validDate(day), false);
    await assert.rejects(open(key, await seal(key, { [day]: 'x' })), /Invalid diary/);
  }
  for (const invalid of [null, [], { '2026-12-25': 42 }]) {
    await assert.rejects(open(key, await seal(key, invalid)), /Invalid diary/);
  }
});
