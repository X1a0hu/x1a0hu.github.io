(() => {
  'use strict';

  const T = window.THREE;
  const objects = window.HulabObjects;
  const catalog = window.HulabCatalog;
  const $ = id => document.getElementById(id);
  const canvas = $('viewport');
  const status = $('status');
  const strip = $('strip');
  const save = $('save-glb');
  const poseButton = $('pose');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const pad = n => String(n).padStart(2, '0');
  const local = location.protocol === 'file:';
  let active, model, state, animation, frame, lastTime, loading, saving;
  let renderer, controls, bounds, scene, camera;

  document.querySelectorAll('[data-icon]').forEach(node => {
    node.outerHTML = `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${window.HULAB_ICONS[node.dataset.icon]}</svg>`;
  });

  function setup() {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return;
    renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    scene = new T.Scene();
    const room = new T.RoomEnvironment();
    const pmrem = new T.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(room, .04).texture;
    room.dispose();
    pmrem.dispose();
    const key = new T.DirectionalLight(0xfff8ed, 1.4);
    key.position.set(-3, 5, 6);
    const rim = new T.DirectionalLight(0xe5edff, 1.6);
    rim.position.set(4, 3, -5);
    scene.add(key, rim);
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 3000);
    camera.position.set(0, 0, 1000);
    controls = new T.OrbitControls(camera, canvas);
    controls.zoomToCursor = true;
    controls.minZoom = .5;
    controls.maxZoom = 4;
    controls.autoRotateSpeed = 1.4;
    controls.addEventListener('start', () => spin(false));
    controls.addEventListener('change', redraw);
    new ResizeObserver(() => {
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
      fit();
      redraw();
    }).observe(canvas);
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      spin(false);
      status.textContent = '正在恢复 3D 视图…';
    });
    canvas.addEventListener('webglcontextrestored', () => { status.textContent = ''; redraw(); });
  }

  function fit() {
    if (!bounds || !renderer) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const mobile = width <= 720;
    const scale = Math.max(bounds.x / (width * (mobile ? .9 : .73)), bounds.y / (height * .78));
    camera.right = width * scale / 2;
    camera.left = -camera.right;
    camera.top = height * scale / 2;
    camera.bottom = -camera.top;
    controls.maxTargetRadius = bounds.length() * .5;
    camera.updateProjectionMatrix();
  }

  function reset() {
    if (!controls) return;
    spin(false);
    controls.target.set(0, 0, 0);
    camera.zoom = 1;
    camera.position.set(-202, 168, 1000);
    camera.updateProjectionMatrix();
    controls.update();
    redraw();
  }

  function redraw() {
    if (!frame && renderer && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function draw(now) {
    frame = 0;
    if (!model) return;
    if (animation) {
      const t = reduce.matches ? 1 : Math.min(1, (now - animation.time) / 850);
      const ease = T.MathUtils.smoothstep(t, 0, 1);
      state = T.MathUtils.lerp(animation.from, animation.to, ease);
      model.pose(state);
      bounds.lerpVectors(animation.startSize, animation.endSize, ease);
      fit();
      if (t === 1) animation = null;
    }
    if (controls.autoRotate) controls.update(Math.min(.06, (now - (lastTime || now)) / 1000));
    lastTime = now;
    renderer.render(scene, camera);
    if (animation || controls.autoRotate) redraw();
  }

  function spin(on) {
    if (!controls) return;
    controls.autoRotate = on;
    $('spin').setAttribute('aria-pressed', String(on));
    redraw();
  }

  function zoom(factor) {
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
    camera.updateProjectionMatrix();
    redraw();
  }

  function dimensions() {
    return new T.Box3().setFromObject(model.root).getSize(new T.Vector3());
  }

  function toggle() {
    if (!model || !renderer) return;
    const to = 1 - (animation?.to ?? Math.round(state));
    model.pose(to);
    animation = { time: performance.now(), from: state, to, startSize: bounds.clone(), endSize: dimensions() };
    model.pose(state);
    poseButton.querySelector('span').textContent = model.action[to];
    redraw();
  }

  function currentIndex() {
    const query = local && location.hash.startsWith('#object?') ? location.hash.slice(8) : location.search;
    const params = new URLSearchParams(query);
    const kind = params.get('kind') || 'albums';
    const format = params.get('format');
    const index = Number(params.get('item') || 0);
    return Math.max(0, catalog.findIndex(entry => entry.kind === kind && entry.index === index && (!format || entry.format === format)));
  }

  function setDetails(entry, index) {
    const { item, kind, label, format } = entry;
    document.title = `${item.title} · 3D 实物 · HULAB`;
    $('object-title').textContent = item.title;
    $('object-artist').textContent = `${item.creator} · ${item.date || item.year}`;
    $('edition').textContent = item.edition || item.venue;
    $('position').textContent = `${label}   ${pad(index + 1)} / ${pad(catalog.length)}`;
    $('return-shelf').href = `./shelf.html?kind=${kind}&item=${entry.index}`;
    for (const link of document.querySelectorAll('#formats a, #strip a')) {
      const selected = link.parentElement === strip ? Number(link.dataset.index) === index : link.dataset.format === format;
      if (selected) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    const selected = strip.children[index];
    const rect = selected.getBoundingClientRect();
    if (rect.left < 10 || rect.right > strip.clientWidth - 10) {
      strip.scrollBy({ left: rect.left - (strip.clientWidth - rect.width) / 2, behavior: reduce.matches ? 'instant' : 'smooth' });
    }
    canvas.setAttribute('aria-label', `${item.title}，${label} 3D 模型。方向键旋转，加减号缩放，回车${format === 'ticket' ? '翻面' : '开合'}。`);
  }

  async function display(index, push = false) {
    const next = catalog[index];
    if (!next || active === next) return;
    if (push) {
      const url = local ? '#object?' + next.url.split('?')[1] : next.url;
      history.pushState(null, '', url);
    }
    active = next;
    const request = loading = Symbol();
    const { item, format } = next;
    setDetails(next, index);
    status.textContent = '正在加载模型…';
    save.disabled = true;
    poseButton.disabled = true;
    animation = null;
    if (model) {
      scene?.remove(model.root);
      objects.dispose(model.root);
      model = null;
    }
    renderer?.clear();
    const fallback = $('fallback');
    fallback.hidden = true;
    canvas.hidden = !renderer;
    document.querySelector('.commands').hidden = !renderer;
    try {
      const image = new Image();
      const src = item.cover || item.photo;
      if (!src || (local && !window.HulabArt?.[src])) throw new Error('Missing texture');
      if (!local) image.crossOrigin = 'anonymous';
      image.src = local ? window.HulabArt[src] : src;
      await image.decode();
      if (request !== loading) return;
      const build = format.endsWith('-vinyl') ? objects.vinyl : objects[format];
      model = build({ item, image, format });
      state = model.initial;
      poseButton.querySelector('span').textContent = model.action[state];
      poseButton.disabled = false;
      save.disabled = saving;
      if (renderer) {
        // Protect the detail in pale, embossed paper while keeping the CD foil bright.
        scene.environmentIntensity = format === 'cd' ? .72 : format === 'ticket' ? .54 : .4;
        bounds = dimensions();
        scene.add(model.root);
        reset();
        fit();
        status.textContent = '';
      } else {
        fallback.src = image.src;
        fallback.hidden = false;
        status.textContent = '当前浏览器未启用 WebGL 2，可直接下载模型。';
      }
    } catch (error) {
      if (request !== loading) return;
      console.error(error);
      fallback.src = item.cover || item.photo;
      fallback.hidden = false;
      status.textContent = '模型加载失败，已显示原图。';
    }
  }

  function picker(parent, entry, index) {
    const a = document.createElement('a');
    a.href = entry.url;
    a.dataset.index = index;
    a.dataset.format = entry.format;
    if (parent === strip) {
      const thumb = new Image();
      thumb.src = entry.item.cover || entry.item.photo;
      thumb.alt = a.title = `${entry.item.title} · ${entry.label}`;
      a.append(thumb);
    } else a.textContent = entry.label;
    a.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      display(index, true);
    });
    parent.append(a);
  }

  save.addEventListener('click', async () => {
    if (!model || saving) return;
    const entry = active;
    saving = save.disabled = true;
    const previous = status.textContent;
    status.textContent = '正在生成 GLB…';
    try {
      const file = await objects.exportModel(model, state);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([file], { type: 'model/gltf-binary' }));
      link.download = `${pad(catalog.indexOf(entry) + 1)}-${entry.format}-${entry.item.title.replace(/[\\/:*?"<>|]/g, '_')}.glb`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      if (active === entry) status.textContent = previous;
    } catch (error) {
      console.error(error);
      if (active === entry) status.textContent = '模型导出失败，请重试。';
    } finally {
      saving = false;
      save.disabled = !model;
    }
  });

  async function init() {
    if (!catalog.length) {
      status.textContent = '当前没有可展示的实物。';
      document.querySelector('.commands').hidden = true;
      return;
    }
    try { setup(); } catch (e) { renderer = null; console.warn(e); }
    const formats = new Set();
    catalog.forEach((entry, i) => {
      if (!formats.has(entry.format)) picker($('formats'), entry, i);
      formats.add(entry.format);
      picker(strip, entry, i);
    });
    const move = delta => display((catalog.indexOf(active) + delta + catalog.length) % catalog.length, true);
    $('previous').onclick = () => move(-1);
    $('next').onclick = () => move(1);
    poseButton.onclick = toggle;
    $('reset').onclick = reset;
    $('spin').onclick = () => spin(!controls.autoRotate);
    $('plus').onclick = () => zoom(1.25);
    $('minus').onclick = () => zoom(.8);
    canvas.addEventListener('keydown', event => {
      if (!controls || event.altKey || event.ctrlKey || event.metaKey) return;
      const step = Math.PI / 12;
      const pos = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      switch (event.key) {
        case 'ArrowLeft': pos.theta -= step; break;
        case 'ArrowRight': pos.theta += step; break;
        case 'ArrowUp': pos.phi -= step; break;
        case 'ArrowDown': pos.phi += step; break;
        case '+': case '=': zoom(1.25); break;
        case '-': zoom(.8); break;
        case 'Enter': toggle(); break;
        default: return;
      }
      event.preventDefault();
      spin(false);
      camera.position.setFromSpherical(pos.makeSafe()).add(controls.target);
      controls.update();
    });
    window.addEventListener('popstate', () => display(currentIndex()));
    document.addEventListener('visibilitychange', redraw);
    reduce.addEventListener('change', () => spin(false));
    await display(currentIndex());
  }

  const artwork = local ? new Promise(resolve => {
    const script = document.createElement('script');
    script.src = './assets/offline-art.js';
    script.onload = script.onerror = resolve;
    document.head.append(script);
  }) : null;
  Promise.all([artwork, document.fonts.load('32px Anton'), document.fonts.load('16px "IBM Plex Mono"'),
    document.fonts.load('700 24px "Space Grotesk"')]).then(init, init);
})();
