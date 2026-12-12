(() => {
  'use strict';

  const { formats } = window.HulabShelf;
  const cacheKey = 'hulab_shelf_cover_cache_v1';
  const lookups = new Map();
  const placeholders = new WeakMap();
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  }

  let cache = {};
  try {
    cache = JSON.parse(localStorage.getItem(cacheKey)) || {};
  } catch { /* Local files and private browsing can restrict storage. */ }

  async function findCover(item, kind, key) {
    const title = item.title || '';
    const term = encodeURIComponent(`${title} ${item.creator || ''}`.trim());
    const entity = { albums: 'album', songs: 'song', books: 'ebook' }[kind] || 'movie';
    const url = kind === 'tv'
      ? `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(title)}`
      : `https://itunes.apple.com/search?term=${term}&entity=${entity}&limit=3`;
    const response = await fetch(url, { referrerPolicy: 'no-referrer' });
    if (!response.ok) return;
    const result = await response.json();
    const tv = result[0]?.show?.image;
    const found = tv?.original || tv?.medium || result.results?.[0]?.artworkUrl100?.replace('100x100bb', '600x600bb');
    if (!found?.startsWith('https://')) return;
    cache[key] = found;
    try {
      localStorage.setItem(cacheKey, JSON.stringify(cache));
    } catch { /* Keep the in-memory copy. */ }
    return found;
  }

  function createCoverImg(item, kind, className = 'art-img', eager = false) {
    const img = document.createElement('img');
    img.className = className;
    // Covers sit next to a title or inside a labelled control.
    img.alt = '';
    img.loading = eager ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    const key = `${kind}:${item.title || ''}::${item.creator || ''}`;
    const src = item.cover || item.photo || item.ticketArt || cache[key];
    const fallback = () => {
      if (!placeholders.has(item)) placeholders.set(item, makeFallbackDataUrl(item));
      const placeholder = placeholders.get(item);
      if (placeholder) img.src = placeholder;
    };
    img.addEventListener('error', fallback, { once: true });
    if (src) img.src = src;
    else {
      fallback();
      // One shared request serves the stage, index and spotlight.
      if (kind !== 'tickets') {
        if (!lookups.has(key)) lookups.set(key, findCover(item, kind, key).catch(() => null));
        lookups.get(key).then(url => { if (url) img.src = url; });
      }
    }
    return img;
  }

  function appendFormatBadges(container, ids, compact = false) {
    for (const id of ids) {
      if (!Object.hasOwn(formats, id)) continue;
      const badge = document.createElement('span');
      badge.className = `format-tag fmt-${id}${compact ? ' is-compact' : ''}`;
      badge.textContent = formats[id];
      container.appendChild(badge);
    }
  }

  function hashStr(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeFallbackDataUrl(item) {
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 180;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    const grad = ctx.createLinearGradient(0, 0, 180, 180);
    grad.addColorStop(0, item.color || '#1f2937');
    grad.addColorStop(1, '#0d1017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 180, 180);

    const seed = hashStr(`${item.title}-${item.creator}`);
    ctx.fillStyle = item.accent || '#ffd60a';
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.arc(90 + ((seed % 30) - 15), 76, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 16px "Space Grotesk", "Noto Sans SC", sans-serif';
    ctx.fillText(String(item.title || '').slice(0, 16), 14, 152, 152);
    return c.toDataURL('image/png');
  }

  function getSpineInk(hexColor) {
    if (!/^#[0-9a-f]{6}$/i.test(hexColor)) return '#ffffff';
    const [r, g, b] = hexColor.slice(1).match(/../g).map(hex => {
      const c = parseInt(hex, 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
  }

  Object.assign(window.HulabShelf, { el, hashStr, getSpineInk, appendFormatBadges, createCoverImg });
})();
