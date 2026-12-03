(() => {
  'use strict';

  const config = window.SITE_CONFIG || {};
  const galleryCfg = window.GALLERY_CONFIG || {};
  const shelfCfg = window.SHELF_CONFIG || {};
  const notesCfg = window.NOTES_CONFIG || {};

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null && value !== '') {
      el.textContent = String(value);
    }
  };

  // 1. 同步基础站点信息
  setText('site-title', config.name || 'HULAB');
  setText('site-tagline', config.tagline || config.about);
  if (config.handle) {
    setText('hero-handle', `${config.handle} · 个人空间`);
  }

  if (config.name) {
    document.title = `${config.name} · 个人空间`;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.content = document.title;
  }

  // 2. 动态同步四个房间的真实馆藏数据与预览（改 *.config.js 即可自动联动首页）
  const albums = Array.isArray(shelfCfg.categories?.albums?.items)
    ? shelfCfg.categories.albums.items
    : [];
  const tickets = Array.isArray(shelfCfg.categories?.tickets?.items)
    ? shelfCfg.categories.tickets.items
    : [];
  const photos = Array.isArray(galleryCfg.items) ? galleryCfg.items : [];
  const notes = Array.isArray(notesCfg.items) ? notesCfg.items : [];

  if (albums.length > 0) setText('stat-albums', albums.length);
  if (tickets.length > 0) setText('stat-tickets', tickets.length);
  if (photos.length > 0) setText('stat-photos', photos.length);
  if (notes.length > 0) setText('stat-notes', notes.length);

  if (albums.length > 0 || tickets.length > 0) {
    const parts = [];
    if (albums.length > 0) parts.push(`${albums.length} 张实体唱片`);
    if (tickets.length > 0) parts.push(`${tickets.length} 场现场`);
    setText('room-shelf-meta', parts.join('，'));
  }

  const sleevesEl = document.getElementById('home-sleeves');
  if (sleevesEl && albums.length > 0) {
    const featuredAlbums = albums.filter(item => item?.cover).slice(0, 5);
    if (featuredAlbums.length > 0) {
      sleevesEl.textContent = '';
      featuredAlbums.forEach(album => {
        const wrap = document.createElement('div');
        wrap.className = 'sleeve-item';
        const img = document.createElement('img');
        img.src = album.cover;
        img.alt = '';
        img.width = 96;
        img.height = 96;
        img.decoding = 'async';
        wrap.appendChild(img);
        sleevesEl.appendChild(wrap);
      });
    }
  }

  if (photos.length > 0) {
    setText('room-gallery-meta', `${photos.length} 组 35mm 影像`);
    const framesEl = document.getElementById('home-frames');
    const featuredPhotos = photos.filter(item => item?.image).slice(0, 2);
    if (framesEl && featuredPhotos.length > 0) {
      framesEl.textContent = '';
      featuredPhotos.forEach((photo, idx) => {
        const frame = document.createElement('div');
        frame.className = 'contact-frame';

        const rebate = document.createElement('div');
        rebate.className = 'contact-rebate';
        const code = document.createElement('span');
        code.textContent = `${String(idx + 1).padStart(2, '0')}A`;
        const meta = document.createElement('span');
        meta.textContent = String(photo.meta || photo.location || '').split(' · ').slice(0, 2).join(' · ');
        rebate.append(code, meta);

        const thumb = document.createElement('div');
        thumb.className = 'contact-thumb';
        const img = document.createElement('img');
        img.src = photo.image;
        img.alt = '';
        img.width = 240;
        img.height = 160;
        img.decoding = 'async';
        thumb.appendChild(img);

        frame.append(rebate, thumb);
        framesEl.appendChild(frame);
      });
    }
  }

  if (notes.length > 0) {
    const latest = notes[0];
    const noteLink = document.getElementById('room-notes-link');
    if (noteLink && latest.slug) {
      noteLink.href = `./notes.html?post=${encodeURIComponent(latest.slug)}`;
    }
    setText('room-note-date', latest.date);
    setText('room-note-count', notes.length > 1 ? `共 ${notes.length} 篇手记` : '最新手记');
    setText('room-note-title', latest.title);
    setText('room-note-summary', latest.summary);
  }

  // 3. 暗房 WebGL 流体光影背景（仅在桌面指针或非滚动交互时拨动，不劫持触屏滚动与文本选择）
  const canvas = document.getElementById('fluid-background');
  const hint = document.getElementById('interaction-hint');
  if (!canvas) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  let engine;
  let unavailable = false;
  let introPlayed = false;
  let introTimer;
  const activePointers = new Set();
  const stopped = () => motion.matches || document.hidden;

  function stopIntro() {
    clearTimeout(introTimer);
    introTimer = undefined;
  }

  function releasePointers() {
    activePointers.forEach(id => {
      engine?.end(id);
      if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    });
    activePointers.clear();
  }

  function openingColors() {
    if (introPlayed || stopped() || !engine || unavailable) return;
    introPlayed = true;
    const total = innerWidth < 600 ? 2 : 3;
    let index = 0;
    const splash = () => {
      if (stopped() || unavailable) return;
      const x = innerWidth * (0.18 + (0.64 * (index + Math.random())) / total);
      const y = innerHeight * (0.16 + Math.random() * 0.36);
      engine.start('intro', x, y);
      engine.end('intro');
      if (++index < total) introTimer = setTimeout(splash, 260);
    };
    splash();
  }

  function updateMotion() {
    const pause = stopped();
    if (!engine && !unavailable && !pause && typeof window.createFluid === 'function') {
      try {
        engine = window.createFluid(canvas);
        canvas.dataset.renderer = 'webgl';
      } catch {
        unavailable = true;
        canvas.dataset.renderer = 'unavailable';
        canvas.hidden = true;
      }
    }
    engine?.setPaused(pause);
    document.body.classList.toggle('motion-paused', pause);
    if (hint) hint.hidden = pause || unavailable || !finePointer.matches;
    if (pause) {
      stopIntro();
      releasePointers();
    } else {
      openingColors();
    }
  }

  window.addEventListener('pointerdown', event => {
    if (stopped() || unavailable || !engine) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // 触屏设备保留原生上下滚动手势，不劫持触摸拖拽
    if (event.pointerType === 'touch') return;
    if (!(event.target instanceof Element) || event.target.closest('a, button, input, textarea, select')) return;
    // 若用户正在划选文字，不拦截选择行为
    if (event.target.closest('h1, h2, p, dt, dd, time')) return;

    introPlayed = true;
    stopIntro();
    activePointers.add(event.pointerId);
    engine.start(event.pointerId, event.clientX, event.clientY);
    document.body.classList.add('has-interacted');
    try { canvas.setPointerCapture(event.pointerId); } catch { /* ignore */ }
  }, { passive: true });

  window.addEventListener('pointermove', event => {
    if (activePointers.has(event.pointerId)) {
      engine?.move(event.pointerId, event.clientX, event.clientY);
    }
  }, { passive: true });

  function endPointer(event) {
    activePointers.delete(event.pointerId);
    engine?.end(event.pointerId);
    if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }

  window.addEventListener('pointerup', endPointer, { passive: true });
  window.addEventListener('pointercancel', endPointer, { passive: true });
  window.addEventListener('blur', releasePointers);
  window.addEventListener('resize', () => engine?.resize(), { passive: true });
  document.addEventListener('visibilitychange', updateMotion);
  motion.addEventListener('change', updateMotion);
  finePointer.addEventListener('change', updateMotion);
  window.addEventListener('pageshow', updateMotion);
  window.addEventListener('pagehide', () => {
    stopIntro();
    releasePointers();
    engine?.setPaused(true);
  });

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stopIntro();
    releasePointers();
    engine?.setPaused(true);
    engine = undefined;
    unavailable = true;
    canvas.hidden = true;
    canvas.dataset.renderer = 'unavailable';
    if (hint) hint.hidden = true;
  });

  canvas.addEventListener('webglcontextrestored', () => {
    unavailable = false;
    canvas.hidden = false;
    updateMotion();
  });

  updateMotion();
})();
