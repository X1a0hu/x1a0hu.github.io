(() => {
  'use strict';

  const canvas = document.getElementById('portrait-light');
  const trigger = document.getElementById('light-trigger');
  const portrait = document.querySelector('.portrait img');
  if (!canvas || !trigger || !portrait) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  const map = light.getContext('2d', { willReadFrequently: true });
  const mask = document.createElement('canvas').getContext('2d');
  if (!ctx || !map || !mask) return;

  const glyphs = '.:+*2=t%#';
  const lights = [];
  const cells = [];
  const lifetime = 2400;
  const resolution = 5;
  let width, height, step, face, pointer, frame, timer, lastPaint;

  function release() {
    if (!pointer) return;
    clearTimeout(pointer.hold);
    if (canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = null;
  }

  function clear() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    release();
    lights.length = 0;
    ctx.clearRect(0, 0, width, height);
  }

  // Keep type and controls legible when the pointer passes beside them. Cache
  // the soft cutouts at light-map resolution instead of measuring each frame.
  function protectText() {
    const rect = canvas.getBoundingClientRect();
    mask.canvas.width = light.width;
    mask.canvas.height = light.height;
    mask.scale(1 / resolution, 1 / resolution);
    const controls = '.identity > :not(h1), #site-title > span:not(.sr-only), .totals a, .site-header, .hero-tools';
    for (const node of document.querySelectorAll(controls)) {
      for (const box of node.getClientRects()) {
        mask.rect(box.left - rect.left, box.top - rect.top, box.width, box.height);
      }
    }
    // Feather each line independently, including on browsers without canvas filters.
    mask.fill();
    mask.lineJoin = 'round';
    for (let i = 1; i <= 10; i++) {
      mask.lineWidth = step * .5 * i;
      mask.globalAlpha = 1 / i;
      mask.stroke();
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
        const index = (Math.floor(y / resolution) * light.width + Math.floor(x / resolution)) * 4;
        cells.push({ x, y, gain, index });
      }
    }
  }

  function resize() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    step = Math.max(13, Math.min(22, Math.round(height / 45)));
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = step * 1.12 + 'px "IBM Plex Mono", monospace';
    // Sample the light at lower resolution, keeping the text sharp on HiDPI screens.
    light.width = Math.ceil(width / resolution);
    light.height = Math.ceil(height / resolution);
    map.scale(1 / resolution, 1 / resolution);
    samplePortrait();
    protectText();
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
    const age = reduced.matches ? 540 : Math.max(0, now - start);
    const reach = 1 - Math.exp(-age / 280);
    const radius = step * (trail ? 6 : 11) * (.48 + reach * .52 + fade * .25);
    const bend = Math.sin(age / 500) * .22;
    map.globalAlpha = (1 - fade ** 2) * (trail ? .32 : .8);
    glow(x, y, radius, radius * .72, .16 + bend, '#72bf89');
    glow(x - radius * .36, y, radius, radius * .42, -.15 + bend, '#db7342');
    glow(x + radius * .33, y - radius * .27, radius * .81, radius * .38, -.56 + bend, '#358adc');
    glow(x + radius * .08, y - radius * .5 * reach, radius * .6, radius * .29, -.34, '#91833c');
  }

  function paint(now) {
    frame = 0;
    lastPaint = now;
    ctx.clearRect(0, 0, width, height);
    map.clearRect(0, 0, width, height);
    map.globalCompositeOperation = 'lighter';
    for (let i = lights.length - 1; i >= 0; i--) {
      const source = lights[i];
      const duration = source.trail ? 900 : lifetime;
      const fade = source.end == null ? 0 : Math.max(0, now - source.end) / duration;
      if (fade >= 1) lights.splice(i, 1);
      else illuminate(source, now, fade);
    }
    if (!lights.length) return;

    map.globalAlpha = 1;
    map.globalCompositeOperation = 'destination-out';
    map.drawImage(mask.canvas, 0, 0, light.width * resolution, light.height * resolution);
    const day = document.documentElement.dataset.theme === 'light';
    ctx.globalAlpha = day ? .74 : .43;
    ctx.drawImage(light, 0, 0, light.width * resolution, light.height * resolution);
    const pixels = map.getImageData(0, 0, light.width, light.height).data;
    for (const { x, y, gain, index: i } of cells) {
      const alpha = pixels[i + 3] / 255;
      if (alpha < .045) continue;
      const brightness = (pixels[i] + 2 * pixels[i + 1] + pixels[i + 2]) / 1020 * alpha;
      const intensity = Math.min(1, brightness * gain * (.95 + .11 * Math.sin(x * 7 + y * 13 + now * .005)));
      ctx.globalAlpha = Math.min(1, intensity * 1.8);
      ctx.fillStyle = day ? '#071831' : pixels[i] > pixels[i + 2] ? '#ffffdc' : '#d6f7ff';
      ctx.fillText(glyphs[Math.floor(intensity * (glyphs.length - 1))], x, y);
    }
    if (reduced.matches) timer = setTimeout(clear, 1800);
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

  canvas.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || !event.isPrimary) return;
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    pointer = { id: event.pointerId, x, y };
    // A tap lights up on release. A deliberate hold can start a stroke in place.
    if (event.pointerType === 'touch') {
      pointer.hold = setTimeout(() => { pointer.light = addLight(x, y, true); }, 220);
    } else pointer.light = addLight(x, y, true);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    const { x, y } = point(event);
    const dx = x - pointer.x, dy = y - pointer.y;
    const distance = Math.hypot(dx, dy);
    if (!pointer.light) {
      if (distance < 14) return;
      if (reduced.matches || Math.abs(dy) >= Math.abs(dx)) return release();
      clearTimeout(pointer.hold);
      pointer.light = addLight(pointer.x, pointer.y, true);
    }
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
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer?.id) return;
    if (pointer.light) pointer.light.end = performance.now();
    else addLight(pointer.x, pointer.y, false);
    release();
  });
  function cancelPointer(event) {
    if (event.pointerId === pointer?.id) clear();
  }
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  trigger.addEventListener('click', () => addLight(face.x, face.y, false));

  canvas.hidden = trigger.hidden = false;
  resize();
  new ResizeObserver(resize).observe(canvas);
  document.fonts.ready.then(protectText);
  new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .05) clear();
  }, { threshold: .05 }).observe(canvas);
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('blur', clear);
  reduced.addEventListener('change', clear);
  new MutationObserver(clear).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
})();
