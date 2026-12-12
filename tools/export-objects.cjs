const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const validator = require('gltf-validator');

function checkAnimation(bytes, data) {
  const clip = data.animations[0];
  assert.ok(clip.channels.length);
  const binary = 28 + bytes.readUInt32LE(12);
  for (const { sampler, target } of clip.channels) {
    const node = data.nodes[target.node];
    const rotation = target.path === 'rotation';
    const rest = node[target.path] || (rotation ? [0, 0, 0, 1] : [0, 0, 0]);
    const output = data.accessors[clip.samplers[sampler].output];
    const view = data.bufferViews[output.bufferView];
    assert.equal(output.componentType, 5126); // FLOAT
    const start = binary + (view.byteOffset || 0) + (output.byteOffset || 0);
    const stride = view.byteStride || rest.length * 4;
    for (const frame of [0, output.count - 1]) {
      rest.forEach((value, i) => {
        const sample = bytes.readFloatLE(start + frame * stride + i * 4);
        assert.ok(Math.abs(sample - value) < 1e-4, `Animation jumps at frame ${frame} on ${node.name}`);
      });
    }
  }
}

async function run() {
  const root = path.resolve(__dirname, '..');
  const out = path.join(root, 'exports', 'models');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--disable-webgl'], // Export works independently of the preview GPU.
  });
  try {
    const page = await browser.newPage();
    page.on('pageerror', console.error);
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text()); });
    await page.goto(pathToFileURL(path.join(root, 'objects.html')).href);
    await page.waitForSelector('#save-glb:enabled');
    const count = await page.locator('#strip a').count();
    for (let i = 0; i < count; i++) {
      await page.locator('#strip a').nth(i).click();
      await page.waitForSelector('#save-glb:enabled');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save-glb')]);
      const name = download.suggestedFilename();
      const bytes = fs.readFileSync(await download.path());
      const result = await validator.validateBytes(new Uint8Array(bytes));
      const { numErrors, numWarnings, messages } = result.issues;
      console.log(name, bytes.length, 'bytes,', numErrors, 'errors,', numWarnings, 'warnings');
      if (numErrors || numWarnings) console.log(messages.filter(m => m.severity < 2).slice(0, 5));
      assert.equal(numErrors, 0);
      assert.equal(numWarnings, 0);
      const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      assert.ok(data.meshes.length);
      checkAnimation(bytes, data);
      assert.ok(data.images.length >= 2 && data.images.every(image => image.bufferView != null));
      fs.writeFileSync(path.join(out, name), bytes);
    }
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
