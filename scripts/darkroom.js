(() => {
  'use strict';

  const trigger = document.getElementById('open-darkroom');
  const dialog = document.getElementById('darkroom');
  const canvas = dialog.querySelector('canvas');
  const message = dialog.querySelector('[role="status"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let engine;
  let loading = false;

  function sync() {
    trigger.hidden = reduced.matches || !dialog.showModal;
    if (trigger.hidden && dialog.open) dialog.close();
    const paused = !dialog.open || document.hidden || reduced.matches;
    if (paused) {
      engine?.setPaused(true);
      return;
    }
    if (!window.createFluid) {
      if (loading) return;
      loading = true;
      const script = document.createElement('script');
      script.src = './vendor/fluid.js';
      script.onload = sync;
      script.onerror = () => { loading = false; message.hidden = false; };
      document.head.append(script);
      return;
    }
    try {
      engine ??= window.createFluid(canvas);
      engine.resize();
      engine.setPaused(false);
      message.hidden = true;
      for (const x of [.3, .55, .72]) {
        engine.start('intro', x * canvas.clientWidth, (.25 + Math.random() * .5) * canvas.clientHeight);
        engine.end('intro');
      }
    } catch {
      message.hidden = false;
    }
  }
  trigger.onclick = () => { dialog.showModal(); sync(); };
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', sync);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !engine) return;
    canvas.setPointerCapture(event.pointerId);
    engine.start(event.pointerId, event.offsetX, event.offsetY);
  });
  canvas.addEventListener('pointermove', event => {
    if (canvas.hasPointerCapture(event.pointerId)) engine?.move(event.pointerId, event.offsetX, event.offsetY);
  });
  canvas.addEventListener('lostpointercapture', event => engine?.end(event.pointerId));
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    engine?.setPaused(true);
    engine = null;
    message.hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', sync);
  window.addEventListener('resize', () => { if (dialog.open) engine?.resize(); });
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
})();
