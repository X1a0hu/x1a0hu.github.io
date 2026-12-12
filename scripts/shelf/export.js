(() => {
  'use strict';

  const { itemFormats, formats, getSpineInk } = window.HulabShelf;

  function exportShelf({ items: visibleItems, kind: activeCategory, category: cat }, { siteName, shelfTitle, handle }) {
    if (visibleItems.length === 0) return;
    const isDark = document.documentElement.dataset.theme === 'dark';
    const cols = Math.min(12, Math.max(6, visibleItems.length));
    const rows = Math.ceil(visibleItems.length / cols);
    const spineW = 62;
    const spineH = 340;
    const gapX = 12;
    const gapY = 28;
    const padX = 60;
    const padY = 110;
    const width = Math.max(760, padX * 2 + cols * spineW + (cols - 1) * gapX);
    const height = padY + rows * spineH + (rows - 1) * gapY + 70;

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = isDark ? '#131311' : '#f3f2ed';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = isDark ? '#f3f2ed' : '#131311';
    ctx.font = '700 28px "Space Grotesk", "Noto Sans SC", sans-serif';
    ctx.fillText(`${siteName} · ${shelfTitle} · ${cat.cnLabel || cat.label || activeCategory} (${visibleItems.length})`, padX, 58);

    ctx.fillStyle = isDark ? '#8a877e' : '#6a675f';
    ctx.font = '400 15px "IBM Plex Mono", monospace';
    ctx.fillText(`${handle} · ${new Date().getFullYear()}`, padX, 84);

    visibleItems.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = padX + col * (spineW + gapX);
      const y = padY + row * (spineH + gapY);
      const bg = item.color || '#1f2937';
      const ink = getSpineInk(bg);

      ctx.fillStyle = bg;
      ctx.fillRect(x, y, spineW, spineH);

      ctx.fillStyle = item.accent || '#ffd60a';
      ctx.fillRect(x, y, spineW, 12);

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, y, 7, spineH);

      ctx.save();
      ctx.translate(x + spineW / 2, y + 48);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 14px "Space Grotesk", "Noto Sans SC", sans-serif';
      ctx.fillText(String(item.title || '').slice(0, 18), 0, 0);
      ctx.restore();

      const badgeText = activeCategory === 'tickets'
        ? String(item.year || '')
        : itemFormats(item).map(f => formats[f] || f).join('/');
      if (badgeText) {
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.72;
        ctx.font = '400 9px "IBM Plex Mono", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText.slice(0, 8), x + spineW / 2, y + spineH - 12);
        ctx.globalAlpha = 1;
      }
    });

    const link = document.createElement('a');
    link.download = `${siteName.toLowerCase()}-shelf-${activeCategory}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  }

  window.HulabShelf.exportShelf = exportShelf;
})();
