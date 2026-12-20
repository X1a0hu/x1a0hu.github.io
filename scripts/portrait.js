(() => {
  'use strict';

  const canvas = document.getElementById('portrait-light');
  const action = document.querySelector('.portrait-action');
  const portrait = document.querySelector('.portrait img');
  const title = document.getElementById('site-title');
  if (!canvas || !action || !portrait || !title) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const map = light.getContext('2d', { willReadFrequently: true });
  const mask = document.createElement('canvas').getContext('2d');
  const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!ctx || !map || !mask || !ink) return;

  const glyphs = 'x1a0hu';
  const pixelFont = getComputedStyle(title).getPropertyValue('--font-mono').trim();
  const lights = [];
  const cells = [];
  const strokes = [];
  const cutouts = [];
  const lifetime = 2400;
  const resolution = 5;
  let staticLight = reduced.matches;
  let width, height, step, face, pointer, frame, timer, lastPaint, titleBox;

  function release() {
    if (!pointer) return;
    if (action.hasPointerCapture(pointer.id)) action.releasePointerCapture(pointer.id);
    pointer = null;
  }

  function clear() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    release();
    lights.length = 0;
    title.style.maskImage = '';
    ctx.clearRect(0, 0, width, height);
  }

  // Keep the controls clear while light passes through the heading.
  function protectControls() {
    const rect = canvas.getBoundingClientRect();
    mask.canvas.width = light.width;
    mask.canvas.height = light.height;
    mask.scale(1 / resolution, 1 / resolution);
    const controls = '.handle, .explore, .site-header';
    for (const node of document.querySelectorAll(controls)) {
      for (const box of node.getClientRects()) {
        mask.rect(box.left - rect.left, box.top - rect.top, box.width, box.height);
      }
    }
    // Feather the edges even on browsers without canvas filters.
    mask.fill();
    mask.lineJoin = 'round';
    for (let i = 1; i <= 10; i++) {
      mask.lineWidth = step * .5 * i;
      mask.globalAlpha = 1 / i;
      mask.stroke();
    }
  }

  function lightIndex(x, y) {
    return (Math.floor(y / resolution) * light.width + Math.floor(x / resolution)) * 4;
  }

  // Offset neighbouring cells through the handle, then shift them with the light.
  function glyphAt(offset, intensity) {
    return glyphs[(offset + Math.floor(intensity * glyphs.length)) % glyphs.length];
  }

  // Sample the laid-out letters once per layout. The browser keeps rendering
  // the real heading, including the coloured ampersand, underneath the mask.
  function sampleTitle() {
    strokes.length = 0;
    const box = title.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const origin = canvas.getBoundingClientRect();
    const left = box.left - origin.left, top = box.top - origin.top;
    const style = getComputedStyle(title);
    const size = parseFloat(style.fontSize);
    const dx = Math.max(2.5, size * .073), dy = dx * 1.14;
    titleBox = { left, top, width: box.width, height: box.height, font: dx * 1.7 + 'px ' + pixelFont };
    // Four samples per axis keep thin strokes at all screen densities.
    const samples = 4;
    ink.canvas.width = Math.ceil(box.width / dx) * samples;
    ink.canvas.height = Math.ceil(box.height / dy) * samples;
    ink.scale(samples / dx, samples / dy);
    ink.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    const ascent = ink.measureText('Mg').fontBoundingBoxAscent ?? size;
    const range = document.createRange();
    const lines = [];
    for (const line of title.querySelectorAll(':scope > span:not(.sr-only)')) {
      lines.push(...line.getClientRects());
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          ink.fillText(node.data[i], rect.left - box.left, rect.top - box.top + ascent);
        }
      }
    }

    const { width: w, height: h } = ink.canvas;
    const image = ink.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += samples) {
      for (let x = 0; x < w; x += samples) {
        let weight = 0, mx = 0, my = 0;
        for (let v = y; v < y + samples; v++) {
          for (let u = x; u < x + samples; u++) {
            const alpha = image[(v * w + u) * 4 + 3];
            weight += alpha;
            mx += alpha * (u + .5);
            my += alpha * (v + .5);
          }
        }
        const coverage = weight / (255 * samples * samples);
        if (coverage < .13) continue;
        // Centre each glyph on the ink, so adjacent letters don't run together.
        const px = left + mx / weight * dx / samples, py = top + my / weight * dy / samples;
        strokes.push({ x: px, y: py, coverage, index: lightIndex(px, py), offset: (x + y) / samples });
      }
    }
    // Leave the spaces and counters free of the much larger background symbols.
    for (const cell of cells) {
      const x = cell.x + origin.left, y = cell.y + origin.top;
      cell.underTitle = lines.some(r => x >= r.left - step / 2 && x <= r.right + step / 2 && y >= r.top && y <= r.bottom);
    }
  }

  // The portrait scales and crops independently of the hero. Match the face,
  // brow and shoulder highlights in .portrait::after in image coordinates.
  function samplePortrait() {
    const rect = canvas.getBoundingClientRect();
    const image = portrait.getBoundingClientRect();
    const left = image.left - rect.left, top = image.top - rect.top;
    face = { x: left + image.width * .49, y: top + image.height * .38 };
    cells.length = 0;
    for (let y = step / 2; y < height; y += step) {
      for (let x = step / 2; x < width; x += step) {
        const u = (x - left) / image.width, v = (y - top) / image.height;
        const spot = (cx, cy, rx, ry) => {
          const dx = (u - cx) / rx, dy = (v - cy) / ry;
          return Math.exp(-dx * dx - dy * dy);
        };
        const gain = .82 + .36 * spot(.49, .38, .09, .07) + .64 * spot(.53, .26, .07, .04)
          + .48 * spot(.38, .91, .08, .23);
        cells.push({ x, y, gain, index: lightIndex(x, y), offset: (x + y) / step });
      }
    }
  }

  function resize() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return clear();
    step = Math.max(13, Math.min(22, Math.round(height / 45)));
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = step * 1.2 + 'px ' + pixelFont;
    // Sample the light at lower resolution, keeping the text sharp on HiDPI screens.
    light.width = Math.ceil(width / resolution);
    light.height = Math.ceil(height / resolution);
    map.scale(1 / resolution, 1 / resolution);
    samplePortrait();
    protectControls();
    sampleTitle();
    clear();
  }

  function glow(x, y, rx, ry, angle, color) {
    map.save();
    map.translate(x, y);
    map.rotate(angle);
    map.scale(rx, ry);
    const gradient = map.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.44, color + '87');
    gradient.addColorStop(1, color + '00');
    map.fillStyle = gradient;
    map.fillRect(-1, -1, 2, 2);
    map.restore();
  }

  // Each press starts its own light. The bands spread from the actual contact
  // point and mix on the map, so overlapping strokes change the characters too.
  function illuminate({ x, y, start, trail }, now, fade) {
    const age = staticLight ? 540 : Math.max(0, now - start);
    const reach = 1 - Math.exp(-age / 280);
    const radius = step * (trail ? 6 : 11) * (.48 + reach * .52 + fade * .25);
    const bend = Math.sin(age / 500) * .22;
    const power = 1 - fade ** 2;
    map.globalAlpha = power * (trail ? .32 : .8);
    glow(x, y, radius, radius * .72, .16 + bend, '#72bf89');
    glow(x - radius * .36, y, radius, radius * .42, -.15 + bend, '#db7342');
    glow(x + radius * .33, y - radius * .27, radius * .81, radius * .38, -.56 + bend, '#358adc');
    glow(x + radius * .08, y - radius * .5 * reach, radius * .6, radius * .29, -.34, '#91833c');

    // Intersect the soft openings from overlapping lights, leaving the native
    // text outside the glow untouched, even at fractional browser zoom.
    if (!strokes.length) return;
    const cx = x - titleBox.left, cy = y - titleBox.top;
    const ry = radius * .72;
    if (cx < -radius || cy < -ry || cx > titleBox.width + radius || cy > titleBox.height + ry) return;
    const opacity = 1 - power * (trail ? .68 : 1);
    cutouts.push(`radial-gradient(${radius}px ${ry}px at ${cx}px ${cy}px, rgba(0,0,0,${opacity}) 24%, black)`);
  }

  // The same light that erases ink reveals tiny ASCII marks along its strokes.
  function paintTitle(pixels, now, day) {
    if (!cutouts.length) return;
    ctx.save();
    ctx.font = titleBox.font;
    for (const { x, y, index: i, coverage, offset } of strokes) {
      const power = pixels[i + 3] / 255;
      if (power < .04) continue;
      const value = power * (.55 + coverage * .5 + .14 * Math.sin(now * .006 + x * .3 + y * .2));
      ctx.globalAlpha = Math.min(1, power * (coverage * 2.3 + .18));
      const warm = pixels[i] > pixels[i + 2];
      ctx.fillStyle = day ? (warm ? '#37170e' : '#002357') : (warm ? '#fffcc2' : '#bcfdff');
      ctx.fillText(glyphAt(offset, value), x, y);
    }
    ctx.restore();
  }

  function paint(now) {
    frame = 0;
    lastPaint = now;
    staticLight = reduced.matches;
    ctx.clearRect(0, 0, width, height);
    map.clearRect(0, 0, width, height);
    cutouts.length = 0;
    map.globalCompositeOperation = 'lighter';
    for (let i = lights.length - 1; i >= 0; i--) {
      const source = lights[i];
      const duration = source.trail ? 900 : lifetime;
      const fade = source.end == null ? 0 : Math.max(0, now - source.end) / duration;
      if (fade >= 1) lights.splice(i, 1);
      else illuminate(source, now, fade);
    }
    title.style.maskImage = cutouts.join(',');
    if (!lights.length) return;

    map.globalAlpha = 1;
    map.globalCompositeOperation = 'destination-out';
    map.drawImage(mask.canvas, 0, 0, light.width * resolution, light.height * resolution);
    const day = document.documentElement.dataset.theme === 'light';
    const pixels = map.getImageData(0, 0, light.width, light.height).data;
    ctx.globalAlpha = day ? .74 : .43;
    ctx.drawImage(light, 0, 0, light.width * resolution, light.height * resolution);
    paintTitle(pixels, now, day);
    for (const { x, y, gain, index: i, underTitle, offset } of cells) {
      if (underTitle) continue;
      const alpha = pixels[i + 3] / 255;
      if (alpha < .045) continue;
      const brightness = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 1020 * alpha;
      const intensity = Math.min(1, brightness * gain * (.95 + .11 * Math.sin(x * 7 + y * 13 + now * .005)));
      ctx.globalAlpha = Math.min(1, intensity * 1.8);
      ctx.fillStyle = day ? '#071831' : pixels[i] > pixels[i + 2] ? '#ffffdc' : '#d6f7ff';
      ctx.fillText(glyphAt(offset, intensity), x, y);
    }
    if (staticLight) timer = setTimeout(clear, 1800);
    else frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    if (now - lastPaint < 1000 / 60 - 1) frame = requestAnimationFrame(animate);
    else paint(now);
  }

  function addLight(x, y, held) {
    const now = performance.now();
    const source = { x, y, start: now, end: held ? null : now };
    if (lights.length >= 18) lights.shift();
    lights.push(source);
    clearTimeout(timer);
    if (!frame) paint(now);
    return source;
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  action.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || !event.isPrimary) return;
    action.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    pointer = { id: event.pointerId, x, y, light: addLight(x, y, true) };
  });
  action.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    const { x, y } = point(event);
    const dx = x - pointer.x, dy = y - pointer.y;
    const distance = Math.hypot(dx, dy);
    if (reduced.matches || distance < step * .7) return;
    // Fill gaps even when a fast drag delivers only a handful of pointer events.
    const segments = Math.min(12, Math.ceil(distance / (step * 2)));
    for (let i = 1; i <= segments; i++) {
      pointer.light.trail = true;
      pointer.light.end = performance.now();
      pointer.light = addLight(pointer.x + dx * i / segments, pointer.y + dy * i / segments, true);
    }
    pointer.x = x;
    pointer.y = y;
  });
  action.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer?.id) return;
    pointer.light.end = performance.now();
    release();
  });
  function cancelPointer(event) {
    if (event.pointerId === pointer?.id) clear();
  }
  action.addEventListener('pointercancel', cancelPointer);
  action.addEventListener('lostpointercapture', cancelPointer);
  // Pointer presses already have a position. Keyboard activation targets the portrait.
  action.addEventListener('click', event => {
    if (event.detail === 0 && face) addLight(face.x, face.y, false);
  });

  action.hidden = false;
  resize();
  new ResizeObserver(resize).observe(canvas);
  document.fonts.ready.then(() => { protectControls(); sampleTitle(); });
  new MutationObserver(clear).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-theme'],
  });
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('blur', clear);
  reduced.addEventListener('change', () => {
    // A new press can already have rendered with this preference before the event arrives.
    if (staticLight !== reduced.matches) clear();
  });
  new MutationObserver(clear).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
})();
