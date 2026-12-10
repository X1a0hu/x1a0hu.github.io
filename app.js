(() => {
  'use strict';

  /* ========================================================================
     1. SCROLL MATH & SINGLE-RAF ENGINE (Scrolltide patterns/engine.md)
     ======================================================================== */
  const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const range = (v, a, b) => clamp((v - a) / (b - a));
  const easeOutCubic = (t) => 1 - (1 - t) ** 3;
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function pinProgress(el) {
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    return { p: clamp(-rect.top / Math.max(1, rect.height - vh)), rect, vh };
  }

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const subscribers = new Set();
  let lenis = null;
  let rafId = 0;

  function onFrame(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  function drive(section, render) {
    if (!section) return () => {};
    let last = -1;
    const run = (force = false) => {
      const { p, rect, vh } = pinProgress(section);
      if (!force && (rect.bottom < -vh * 0.25 || rect.top > vh * 1.25)) return;
      if (!force && Math.abs(p - last) < 0.00005) return;
      last = p;
      render(p, rect, vh);
    };
    run(true);
    const unsub = onFrame(() => run(false));
    window.addEventListener('resize', () => run(true), { passive: true });
    return unsub;
  }

  function scrollToTarget(hashOrY) {
    const target = typeof hashOrY === 'number' ? hashOrY : document.querySelector(hashOrY);
    if (target == null) return;
    if (lenis) lenis.scrollTo(target, { duration: 1.4 });
    else if (typeof target === 'number') window.scrollTo({ top: target });
    else target.scrollIntoView();
  }

  function syncLenis() {
    if (motionQuery.matches) {
      if (lenis) { lenis.destroy(); lenis = null; }
      return;
    }
    if (!lenis && typeof window.Lenis === 'function') {
      lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.92 });
    }
  }

  function startLoop() {
    syncLenis();
    const tick = (time) => {
      lenis?.raf(time);
      subscribers.forEach((fn) => fn(time));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  /* ========================================================================
     2. SITE CONFIG, DYNAMIC COUNTS & DIALOGS
     ======================================================================== */
  const config = window.SITE_CONFIG || {};
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value) el.textContent = value;
  };
  setText('site-title', config.name);
  setText('footer-name', config.name);
  setText('about-description', config.about);
  setText('closing-statement', config.about);
  document.querySelectorAll('[data-profile-name]').forEach((node) => {
    node.textContent = config.name || 'HULAB';
  });
  setText('year', String(new Date().getFullYear()));
  if (config.name) document.title = `${config.name} · 个人空间`;
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.content = document.title;

  function setLink(selector, value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:') {
        document.querySelectorAll(selector).forEach((node) => { node.href = url.href; });
      }
    } catch { /* Keep static HTML fallback */ }
  }
  setLink('#github-link, [data-github-link]', config.github);
  setLink('#projects-link, [data-projects-link]', config.projects);
  setLink('#source-link', config.source);

  // Pull real counts from shelf.config.js & gallery.config.js so numbers never drift
  const shelf = window.SHELF_CONFIG?.categories;
  const gallery = window.GALLERY_CONFIG;
  if (shelf) {
    const albumCount = shelf.albums?.items?.length ?? 12;
    const ticketCount = shelf.tickets?.items?.length ?? 4;
    const totalShelf = Object.values(shelf).reduce((sum, cat) => sum + (cat.items?.length ?? 0), 0);
    setText('stat-albums', String(albumCount).padStart(2, '0'));
    setText('stat-tickets', String(ticketCount).padStart(2, '0'));
    setText('stat-total', String(totalShelf));
    setText('card-stat-shelf', `${albumCount} 张实体唱片 · ${ticketCount} 张演出票根`);
  }
  if (gallery?.items) {
    const photoCount = gallery.items.length;
    setText('stat-photos', String(photoCount).padStart(2, '0'));
    setText('card-stat-gallery', `${String(photoCount).padStart(2, '0')} 卷暗房实况`);
  }

  // Smooth anchor scrolling & back-to-top
  document.querySelectorAll('[data-scroll-target]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = link.getAttribute('data-scroll-target');
      if (!target) return;
      event.preventDefault();
      scrollToTarget(target);
    });
  });
  document.getElementById('back-top-btn')?.addEventListener('click', () => scrollToTarget(0));

  /* ========================================================================
     3. LIVE HUD READOUTS (LOCAL CLOCK + GLOBAL SCROLL %)
     ======================================================================== */
  const clockEl = document.getElementById('nav-clock');
  const progressEl = document.getElementById('nav-progress');
  function updateClock() {
    if (!clockEl) return;
    try {
      clockEl.textContent = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    } catch { clockEl.textContent = '--:--'; }
  }
  updateClock();
  setInterval(updateClock, 30_000);

  let lastPct = -1;
  onFrame(() => {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.round(clamp(window.scrollY / maxScroll) * 100);
    if (pct !== lastPct && progressEl) {
      lastPct = pct;
      progressEl.textContent = `${String(pct).padStart(2, '0')}%`;
    }
  });

  /* ========================================================================
     4. WEBGL FLUID DARKROOM (PAUSES AUTOMATICALLY OFF-HERO / REDUCED MOTION)
     ======================================================================== */
  const canvas = document.getElementById('fluid-background');
  const heroStage = document.getElementById('hero-stage');
  const hint = document.getElementById('interaction-hint');
  let engine;
  let unavailable = false;
  let introPlayed = false;
  let introTimer;
  let heroOnScreen = true;
  const activePointers = new Set();

  const fluidStopped = () => (
    motionQuery.matches
    || document.hidden
    || !heroOnScreen
    || Boolean(document.querySelector('dialog[open]'))
  );

  function stopIntro() { clearTimeout(introTimer); introTimer = undefined; }

  function releasePointers() {
    activePointers.forEach((id) => {
      engine?.end(id);
      if (canvas?.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    });
    activePointers.clear();
  }

  function openingColors() {
    if (introPlayed || fluidStopped() || !engine || unavailable) return;
    introPlayed = true;
    const total = innerWidth < 600 ? 3 : 4;
    let index = 0;
    const splash = () => {
      if (fluidStopped() || unavailable) return;
      const bounds = canvas.getBoundingClientRect();
      const x = bounds.left + bounds.width * (0.16 + 0.68 * (index + Math.random()) / total);
      const y = bounds.top + bounds.height * (0.22 + Math.random() * 0.44);
      engine.start('intro', x, y);
      engine.end('intro');
      if (++index < total) introTimer = setTimeout(splash, 240);
    };
    splash();
  }

  function updateFluidMotion() {
    if (!canvas) return;
    const pause = fluidStopped();
    if (!engine && !unavailable && !pause && typeof window.createFluid === 'function') {
      try { engine = window.createFluid(canvas); canvas.dataset.renderer = 'webgl'; }
      catch { unavailable = true; canvas.dataset.renderer = 'unavailable'; canvas.hidden = true; }
    }
    engine?.setPaused(pause);
    document.body.classList.toggle('motion-paused', pause);
    if (hint) hint.hidden = motionQuery.matches || unavailable;
    if (pause) { stopIntro(); releasePointers(); }
    else openingColors();
  }

  window.addEventListener('pointerdown', (event) => {
    if (fluidStopped() || unavailable || !engine || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest('.hero-pin') || event.target.closest('a, button')) return;
    introPlayed = true;
    stopIntro();
    activePointers.add(event.pointerId);
    engine.start(event.pointerId, event.clientX, event.clientY);
    document.body.classList.add('has-interacted');
    try { canvas.setPointerCapture(event.pointerId); } catch { /* Window fallback covers it */ }
  }, { passive: true });

  window.addEventListener('pointermove', (event) => {
    if (activePointers.has(event.pointerId)) engine?.move(event.pointerId, event.clientX, event.clientY);
  }, { passive: true });

  function endPointer(event) {
    activePointers.delete(event.pointerId);
    engine?.end(event.pointerId);
    if (canvas?.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }
  window.addEventListener('pointerup', endPointer, { passive: true });
  window.addEventListener('pointercancel', endPointer, { passive: true });
  window.addEventListener('blur', releasePointers);
  window.addEventListener('resize', () => engine?.resize(), { passive: true });

  canvas?.addEventListener('webglcontextlost', (event) => {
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
  canvas?.addEventListener('webglcontextrestored', () => {
    unavailable = false;
    canvas.hidden = false;
    updateFluidMotion();
  });

  // Dialogs (Notes & About)
  document.querySelectorAll('[data-dialog]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const dialog = document.getElementById(link.dataset.dialog);
      if (!dialog?.showModal) return;
      event.preventDefault();
      dialog.showModal();
      lenis?.stop();
      updateFluidMotion();
    });
  });
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.querySelector('.close-panel')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      lenis?.start();
      updateFluidMotion();
    });
    dialog.addEventListener('click', (event) => {
      const rect = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) {
        dialog.close();
      }
    });
  });

  /* ========================================================================
     5. STAGE 1: HERO SCROLL CHOREOGRAPHY (BEATS AS WINDOWS)
     // 0.00–0.40  Opening fluid darkroom & HULAB wordmark recede cleanly
     // 0.34–0.58  Manifesto resolves (blur clears, settles into center)
     // 0.58–1.00  Manifesto & real archive metrics hold cleanly until unpin
     ======================================================================== */
  const heroOpening = document.getElementById('hero-opening');
  const heroTitle = document.getElementById('site-title');
  const heroStatement = document.getElementById('hero-statement');
  const statementCopy = document.getElementById('statement-copy');
  const heroDepthVal = document.getElementById('hero-depth-val');

  if (heroStage && heroOpening && heroStatement) {
    // Pause WebGL once hero leaves viewport ("One heavy thing per viewport")
    if ('IntersectionObserver' in window) {
      const heroIO = new IntersectionObserver((entries) => {
        heroOnScreen = entries[0]?.isIntersecting ?? true;
        updateFluidMotion();
      }, { threshold: 0.01 });
      heroIO.observe(heroStage);
    }

    drive(heroStage, (p) => {
      const openOut = smoothstep(range(p, 0.04, 0.4));
      heroOpening.style.opacity = String(1 - openOut);
      heroOpening.style.transform = `translate3d(0, ${-openOut * 8}vh, 0)`;
      heroOpening.style.pointerEvents = openOut > 0.7 ? 'none' : 'auto';

      if (heroTitle) {
        const s = lerp(1, 1.1, openOut);
        heroTitle.style.transform = `scale(${s})`;
      }
      if (canvas) {
        canvas.style.opacity = String(lerp(1, 0.14, smoothstep(range(p, 0.08, 0.55))));
      }

      const stmtIn = easeOutCubic(range(p, 0.34, 0.58));
      heroStatement.style.opacity = String(stmtIn);
      heroStatement.style.transform = `translate3d(0, ${lerp(28, 0, stmtIn)}px, 0)`;
      if (statementCopy) {
        const blur = (1 - stmtIn) * 8;
        statementCopy.style.filter = blur > 0.15 ? `blur(${blur.toFixed(1)}px)` : '';
      }

      if (heroDepthVal) {
        heroDepthVal.textContent = String(Math.round(p * 100)).padStart(3, '0');
      }
    });
  }

  /* ========================================================================
     6. STAGE 2: SIDEWAYS PHYSICAL RECORD REEL (patterns/reel.md)
     ======================================================================== */
  const reelStage = document.getElementById('reel-stage');
  if (reelStage) {
    const viewport = document.getElementById('reel-viewport');
    const track = reelStage.querySelector('.reel__track');
    const cards = [...reelStage.querySelectorAll('.reel__card')];
    const imgs = cards.map((c) => c.querySelector('img'));
    const bar = reelStage.querySelector('.reel__bar > span');
    const nowEl = reelStage.querySelector('.reel__now');
    const totalEl = reelStage.querySelector('.reel__total');
    const metaEl = document.getElementById('reel-active-meta');
    const noteEl = document.getElementById('reel-active-note');

    if (totalEl) totalEl.textContent = String(cards.length).padStart(2, '0');
    let activeIdx = -1;

    drive(reelStage, (p) => {
      const vw = window.innerWidth;
      const isMobile = vw < 768;
      const vpRect = viewport ? viewport.getBoundingClientRect() : { left: 0, width: vw };
      const focusX = isMobile ? vw * 0.48 : vpRect.left + vpRect.width * 0.42;
      const k = range(p, 0.04, 0.96);
      const travel = Math.max(0, track.scrollWidth - vpRect.width);
      track.style.transform = `translate3d(${-k * travel}px, 0, 0)`;

      // Read all rects before writing styles (avoid layout thrashing)
      const rects = cards.map((c) => c.getBoundingClientRect());
      let nearest = 0;
      let best = Infinity;
      const reduced = motionQuery.matches;

      rects.forEach((r, i) => {
        const off = (r.left + r.width / 2 - focusX) / Math.max(1, vpRect.width);
        const a = clamp(Math.abs(off) * (isMobile ? 1.25 : 1.18));
        cards[i].style.opacity = String(1 - a * 0.56);
        cards[i].style.transform = `scale(${1 - a * 0.07})`;
        if (imgs[i]) {
          imgs[i].style.transform = reduced
            ? 'scale(1)'
            : `translate3d(${off * -40}px, 0, 0) scale(1.14)`;
        }
        if (Math.abs(off) < best) {
          best = Math.abs(off);
          nearest = i;
        }
      });

      if (bar) bar.style.transform = `scaleX(${k})`;
      if (nearest !== activeIdx) {
        activeIdx = nearest;
        const card = cards[nearest];
        if (nowEl) nowEl.textContent = String(nearest + 1).padStart(2, '0');
        if (metaEl) metaEl.textContent = `${card.dataset.creator} · ${card.dataset.year} · ${card.dataset.edition}`;
        if (noteEl) noteEl.textContent = card.dataset.note || '';
      }
    });
  }

  /* ========================================================================
     7. STAGE 3: DRAWN CONCERT TRAJECTORY (patterns/drawn.md)
     ======================================================================== */
  const routeStage = document.getElementById('route-stage');
  if (routeStage) {
    const ROUTE_STOPS = [
      {
        serial: 'LEG 01 · SHA-240705',
        date: '2024.07.05',
        title: '轻舟已过万重山 · 上海站',
        meta: '南青乐队 · 万代南梦宫上海文化中心 梦想剧场',
        note: '七月夏夜在梦想剧场听见南青，轻舟已过万重山，每一段编排都克制而滚烫。',
        kmStart: 0,
        kmEnd: 14,
      },
      {
        serial: 'LEG 02 · SHA-241129',
        date: '2024.11.29',
        title: '自然友谊 2024 · 上海站',
        meta: '万能青年旅店 / 诱导社 / 深蓝儿童 / 鸡毛大乐队 · 瓦肆 VAS est',
        note: '自然而然，友谊第一。下午逛幻觉贸易展售，晚上看四支乐队轮番登场。',
        kmStart: 14,
        kmEnd: 29,
      },
      {
        serial: 'LEG 03 · SHA-260417',
        date: '2026.04.17',
        title: '「美丽人生」新专辑巡演 · 上海站',
        meta: '岛屿心情 · Modern Sky LAB 摩登天空',
        note: '瑞虹天地月亮湾的春夜，英伦吉他与清爽律动把整晚都照得很亮。',
        kmStart: 29,
        kmEnd: 48,
      },
      {
        serial: 'LEG 04 · KUL-261113',
        date: '2026.11.13',
        title: '2026 叁缺壹巡演 · 吉隆坡站',
        meta: '李志 · IDEA LIVE ARENA · Kuala Lumpur',
        note: '跨越赤道去听的一场叁缺壹现场，吉隆坡的夜色与全场大合唱都留在耳朵里。',
        kmStart: 48,
        kmEnd: 3760,
      },
    ];

    const legs = [...routeStage.querySelectorAll('.route__legs path')];
    const legLengths = legs.map((path) => path.getTotalLength());
    const nodes = [...routeStage.querySelectorAll('.route__node')];
    const pips = [...routeStage.querySelectorAll('.route__pip')];
    const posters = [...routeStage.querySelectorAll('.route__poster')];
    const rider = document.getElementById('route-rider');
    const kmEl = document.getElementById('route-km');
    const serialEl = document.getElementById('route-serial');
    const dateEl = document.getElementById('route-date');
    const titleEl = document.getElementById('route-show-title');
    const metaEl = document.getElementById('route-show-meta');
    const noteEl = document.getElementById('route-show-note');

    let currentLeg = -1;

    drive(routeStage, (p) => {
      const u = range(p, 0.05, 0.94) * legs.length;
      const active = clamp(Math.floor(u), 0, legs.length - 1);

      legs.forEach((path, i) => {
        const k = easeOutCubic(clamp(u - i));
        path.style.strokeDashoffset = String(1 - k);
        if (i === active && rider) {
          const pt = path.getPointAtLength(legLengths[i] * k);
          rider.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
        }
      });

      const localK = easeOutCubic(clamp(u - active));
      const stop = ROUTE_STOPS[active];
      const kmVal = Math.round(lerp(stop.kmStart, stop.kmEnd, localK));
      if (kmEl) kmEl.textContent = kmVal.toLocaleString('en-US');

      if (active !== currentLeg) {
        currentLeg = active;
        nodes.forEach((n, i) => n.classList.toggle('is-reached', i <= active));
        pips.forEach((pip, i) => pip.classList.toggle('is-active', i <= active));
        posters.forEach((img, i) => img.classList.toggle('is-active', i === active));
        if (serialEl) serialEl.textContent = stop.serial;
        if (dateEl) dateEl.textContent = stop.date;
        if (titleEl) titleEl.textContent = stop.title;
        if (metaEl) metaEl.textContent = stop.meta;
        if (noteEl) noteEl.textContent = stop.note;
      }
    });
  }

  /* ========================================================================
     8. REVEALS & EDGE-TO-EDGE FITTED WORDMARK (patterns/reveals.md & type.md)
     ======================================================================== */
  function watchReveals() {
    const targets = [...document.querySelectorAll('[data-reveal]')];
    if (!targets.length) return;
    if (!('IntersectionObserver' in window) || motionQuery.matches) {
      targets.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach((el) => io.observe(el));
    // Safety fallback so nothing ever stays hidden
    setTimeout(() => {
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 1.1) el.classList.add('is-in');
      });
    }, 1800);
  }

  function fitText(el) {
    if (!el || !el.parentElement) return;
    const parent = el.parentElement;
    const PROBE = 100;
    const fit = () => {
      el.style.fontSize = `${PROBE}px`;
      const cs = getComputedStyle(parent);
      const available = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const natural = el.offsetWidth;
      if (natural > 0 && available > 0) {
        el.style.fontSize = `${Math.floor((PROBE * available) / natural)}px`;
      }
    };
    fit();
    document.fonts?.ready.then(fit);
    if ('ResizeObserver' in window) {
      new ResizeObserver(fit).observe(parent);
    } else {
      window.addEventListener('resize', fit, { passive: true });
    }
  }

  /* ========================================================================
     9. LIFECYCLE & BOOT
     ======================================================================== */
  document.addEventListener('visibilitychange', updateFluidMotion);
  motionQuery.addEventListener('change', () => {
    syncLenis();
    updateFluidMotion();
    if (motionQuery.matches) {
      document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-in'));
    }
  });
  window.addEventListener('pageshow', updateFluidMotion);
  window.addEventListener('pagehide', () => {
    stopIntro();
    releasePointers();
    engine?.setPaused(true);
    cancelAnimationFrame(rafId);
  });

  watchReveals();
  fitText(document.getElementById('closing-wordmark'));
  updateFluidMotion();
  startLoop();
})();
