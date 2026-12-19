(() => {
  'use strict';

  const canvas = document.getElementById('portrait-light');
  const portrait = canvas.parentElement;
  const silhouette = portrait.querySelector('img');
  const hero = document.getElementById('hero-stage');
  const toggle = document.getElementById('toggle-motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // The portrait is a 1600 × 900 drawing. Only its centre needs moving light.
  // Paint a small light map, then sample it at the centre of each 20px cell.
  const light = document.createElement('canvas');
  light.width = 200;
  light.height = 225;
  const map = light.getContext('2d', { willReadFrequently: true });
  const glyphs = '.:+*2=t';
  const cells = [];
  for (let y = 90; y < 900; y += 20) {
    for (let x = 90; x < 750; x += 20) {
      const sample = (Math.floor(y / 4) * light.width + Math.floor(x / 4)) * 4;
      cells.push({ x, y, sample, phase: Math.random() * 2 * Math.PI });
    }
  }

  function glow(x, y, rx, ry, angle, color) {
    map.save();
    map.translate(x - 320, y);
    map.rotate(angle);
    map.scale(rx, ry);
    const gradient = map.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.42, color + '88');
    gradient.addColorStop(1, color + '00');
    map.fillStyle = gradient;
    map.fillRect(-1, -1, 2, 2);
    map.restore();
  }

  let phase = 0;
  let aimX = 0, aimY = 0, offsetX = 0, offsetY = 0;
  function paint() {
    const turn = Math.sin(phase) * .7 + Math.sin(2 * phase + .2) * .3;
    const tilt = Math.cos(phase * 2 - .5);
    const x = 778 + 54 * turn + offsetX;
    const y = 346 - 25 * turn + tilt * 7 + offsetY;
    const shoulder = 597 + 18 * Math.sin(phase + .3);
    silhouette.style.transform = 'rotate(' + (turn * 3 + offsetX * .03) + 'deg)';

    map.setTransform(.25, 0, 0, .25, 0, 0);
    map.fillStyle = '#000';
    map.globalCompositeOperation = 'source-over';
    map.fillRect(0, 0, 800, 900);
    map.globalCompositeOperation = 'lighter';
    // Oblique warm spill, two bands on the face, cool light along the coat.
    glow(x - 91, y - 31, 260, 83, -.21, '#492419');
    glow(x + 13, y - 82, 223, 91, -.53, '#5e3624');
    glow(x + 64, y - 107, 139, 53, -.24 - .11 * turn, '#819b4e');
    glow(x + 111, y - 112, 91, 60, -.31, '#24597b');
    glow(x + 113, y + 8, 112, 77, .35, '#225489');
    glow(x + 2, y, 228, 89, .16, '#5f5024');
    glow(x + 1, y, 119, 97, -.44, '#447c44');
    glow(x + 43, y + 50, 102, 74, .47, '#463126');
    glow(shoulder - 2, 845 + tilt * 21, 188, 353, -.38, '#424666');
    glow(shoulder + 19, 813 + turn * 25, 137, 252, -.38, '#999f61');

    const pixels = map.getImageData(0, 0, light.width, light.height).data;
    ctx.globalAlpha = 1;
    ctx.drawImage(light, 0, 0, 800, 900);
    ctx.fillStyle = '#ffffdf';
    for (const { x, y, sample, phase: seed } of cells) {
      const power = (pixels[sample] + 2 * pixels[sample + 1] + pixels[sample + 2]) / 1020;
      if (power < .08) continue;
      const flicker = Math.sin(phase * 5 + seed);
      const intensity = Math.max(0, power - .07 + flicker * .07);
      ctx.globalAlpha = Math.min(.89, intensity * 1.42);
      ctx.fillText(glyphs[Math.min(glyphs.length - 1, Math.floor(intensity * 8.5))], x, y);
    }
  }

  function resize() {
    const scale = Math.min(1.75, canvas.clientWidth * devicePixelRatio / 800);
    canvas.width = Math.round(800 * scale);
    canvas.height = Math.round(900 * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '23px "IBM Plex Mono", monospace';
    paint();
    portrait.classList.add('ready');
  }

  let paused = false, visible = false, frame, previous;
  function animate(now) {
    const elapsed = now - previous;
    if (elapsed >= 1000 / 30 - 1) {
      previous = now;
      phase += Math.min(elapsed, 80) * 2 * Math.PI / 9400;
      offsetX += (aimX - offsetX) * .07;
      offsetY += (aimY - offsetY) * .07;
      paint();
    }
    frame = requestAnimationFrame(animate);
  }
  function sync() {
    cancelAnimationFrame(frame);
    toggle.hidden = reduced.matches;
    if (paused || reduced.matches || !visible || document.hidden || document.querySelector('dialog[open]')) return;
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.classList.toggle('paused', paused);
    toggle.title = paused ? '播放背景动画' : '暂停背景动画';
    toggle.setAttribute('aria-label', toggle.title);
    sync();
  });
  hero.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reduced.matches || paused) return;
    const rect = hero.getBoundingClientRect();
    aimX = (event.clientX / rect.width - .5) * 60;
    aimY = ((event.clientY - rect.top) / rect.height - .5) * 40;
  });
  hero.addEventListener('pointerleave', () => { aimX = aimY = 0; });
  new ResizeObserver(resize).observe(canvas);
  // A thin strip can stay on screen after following #spaces due to scroll-padding.
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .05;
    sync();
  }, { threshold: .05 }).observe(hero);
  document.addEventListener('visibilitychange', sync);
  // Quick views are removed on close. Observe the attribute even on browsers
  // that do not dispatch dialog toggle events before removal.
  new MutationObserver(sync).observe(document.body, {
    subtree: true, attributes: true, attributeFilter: ['open'],
  });
  reduced.addEventListener('change', sync);
  resize();
  document.fonts.ready.then(paint);
})();
