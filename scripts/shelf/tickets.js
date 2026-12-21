(() => {
  'use strict';

  const { el, createCoverImg, hashStr } = window.HulabShelf;

  function buildBarcode(seedStr) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'ticket-barcode-svg');
    svg.setAttribute('viewBox', '0 0 46 112');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    let h = hashStr(seedStr || 'ticket');
    let y = 2;
    const widths = [1.2, 2.2, 1.0, 3.0, 1.4, 2.5];
    const gaps = [1.1, 1.8, 1.2, 2.4, 1.3];

    // 首尾保护条
    const addBar = (top, thickness) => {
      const r = document.createElementNS(svgNS, 'rect');
      r.setAttribute('x', '0');
      r.setAttribute('y', top.toFixed(1));
      r.setAttribute('width', '46');
      r.setAttribute('height', thickness.toFixed(1));
      r.setAttribute('fill', 'currentColor');
      r.setAttribute('shape-rendering', 'crispEdges');
      svg.appendChild(r);
    };

    addBar(y, 1.6); y += 2.8;
    addBar(y, 1.2); y += 2.6;

    let i = 0;
    while (y < 102) {
      h = Math.imul(h ^ (i * 31 + 17), 16777619) >>> 0;
      const barH = widths[h % widths.length];
      const gapH = gaps[(h >>> 4) % gaps.length];
      if (y + barH > 103) break;
      addBar(y, barH);
      y += barH + gapH;
      i++;
    }

    addBar(105.4, 1.2);
    addBar(108.0, 1.8);
    return svg;
  }

  function makeSpecCell(label, value, extraClass = '') {
    const cell = el('div', `tk-spec${extraClass ? ` ${extraClass}` : ''}`);
    const k = el('span', 'tk-spec-k', label);
    const v = el('strong', 'tk-spec-v', value || '—');
    cell.append(k, v);
    return cell;
  }

  function dateAndVenue(item) {
    const specs = el('div', 'tk-specs tk-specs-2');
    specs.append(
      makeSpecCell('日期 DATE', [item.date, item.time].filter(Boolean).join(' · ')),
      makeSpecCell('场馆 VENUE', item.venue || item.city),
    );
    return specs;
  }

  // 票根正面随演出主题变化，各主题共用右侧副券。
  function buildTicketStub(item, index) {
    const btn = el('button');
    btn.dataset.idx = String(index);
    if (item.photo) {
      btn.className = 'ticket-art-card';
      btn.setAttribute('aria-label', [item.title, item.creator, item.date || item.year].filter(Boolean).join(' · '));
      const img = createCoverImg({ ...item, cover: item.photo }, 'tickets', 'ticket-art-img', index < 6);
      img.alt = `${item.title || ''} 实拍演出票根`;
      btn.appendChild(img);
      return btn;
    }

    const theme = ['prism', 'mint', 'woodblock', 'print'].includes(item.ticketTheme) ? item.ticketTheme : 'ocean';
    btn.className = `ticket-card tk-${theme}`;
    btn.style.setProperty('--tk-accent', item.accent || '#ffd60a');

    // 1. 左侧全出血艺术海报舞台（根据每场海报比例做融合羽化或版画框）
    const art = el('div', 'tk-art');
    if (item.cover) {
      art.appendChild(createCoverImg(item, 'tickets', 'tk-art-img', index < 6));
    }

    // 2. 中部：按每场演出的视觉语言构建专属实体票排版
    const body = el('div', 'tk-body');

    if (theme === 'print') {
      btn.style.setProperty('--tk-paper', item.color);
      const head = el('div', 'tk-head');
      head.append(el('span', 'tk-kicker', item.subtitle), el('strong', 'tk-code', item.cityCode));
      const hero = el('div', 'tk-hero');
      hero.append(
        el('p', 'tk-artist', item.creator),
        el('h3', 'tk-title', item.displayTitle || item.title),
        el('p', 'tk-subline', item.displaySub),
      );
      body.append(head, hero, dateAndVenue(item));
    } else if (theme === 'ocean') {
      // 【李志 · 跨海登机纪念票】
      const head = el('div', 'tk-head');

      const kicker = el('span', 'tk-kicker', ['BOARDING PASS', item.seat?.toUpperCase()].filter(Boolean).join(' · '));

      const route = el('span', 'tk-route-badge');
      route.innerHTML = '<span>LIVE</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7.2 2.4L13.5 21 21 3Z"/></svg>';
      route.append(el('strong', '', item.cityCode || item.city));

      head.append(kicker, route);

      const hero = el('div', 'tk-hero');

      const artist = el('p', 'tk-artist', item.creator || '');

      const title = el('h3', 'tk-title', item.displayTitle || item.title || '');

      const enSub = el('p', 'tk-ocean-en', item.subtitle || '');

      hero.append(artist, title, enSub);

      const specs = el('div', 'tk-specs tk-specs-3');
      specs.append(
        makeSpecCell('DATE', item.date || item.year),
        makeSpecCell('SHOWTIME', item.time),
        makeSpecCell('VENUE', item.venue || item.city, 'is-wide'),
      );

      body.append(head, hero, specs);
    } else if (theme === 'prism') {
      // 【岛屿心情 · 虹彩全息烫印纪念票】
      const vRail = el('span', 'tk-vertical-credit', item.verticalTag || item.creator || '');
      body.appendChild(vRail);

      const inner = el('div', 'tk-prism-inner');

      const head = el('div', 'tk-head');

      const kicker = el('span', 'tk-kicker', item.subtitle || item.creator);

      const city = item.city?.split(' ').at(-1).toUpperCase();
      const foilTag = el('span', 'tk-foil-pill', [city, item.stubDate].filter(Boolean).join(' · '));

      head.append(kicker, foilTag);

      const hero = el('div', 'tk-hero');

      const title = el('h3', 'tk-title', item.displayTitle || item.title || '');

      const sub = el('p', 'tk-subline', item.displaySub || '');

      hero.append(title, sub);

      const specs = el('div', 'tk-specs tk-specs-3');
      specs.append(
        makeSpecCell('DATE', item.date),
        makeSpecCell('TIME', item.time),
        makeSpecCell('VENUE', item.venue || item.city, 'is-wide'),
      );

      inner.append(head, hero, specs);
      body.appendChild(inner);
    } else if (theme === 'mint') {
      // 【自然友谊 2024 · 荧光薄荷丝网独立印刷票】
      const head = el('div', 'tk-head tk-mint-head');

      const brandWrap = el('div', 'tk-mint-brand');
      const big = el('strong', 'tk-mint-logo', item.displayTitle || item.title);
      const outline = el('span', 'tk-mint-outline', 'LIVE & SHOP');
      brandWrap.append(big, outline);

      const motto = el('span', 'tk-mint-motto', item.subtitle?.split(' · ').at(-1));

      head.append(brandWrap, motto);

      const lineupWrap = el('div', 'tk-lineup');
      const bands = Array.isArray(item.lineup) ? item.lineup : String(item.creator || '').split('/').map(s => s.trim()).filter(Boolean);
      bands.forEach(name => {
        const pill = el('span', 'tk-band-chip', name);
        lineupWrap.appendChild(pill);
      });

      const schedGrid = el('div', 'tk-mint-grid');
      const scheds = Array.isArray(item.schedule) ? item.schedule : [];
      scheds.forEach(s => schedGrid.appendChild(makeSpecCell(s.k, s.v)));
      schedGrid.appendChild(makeSpecCell('VENUE', item.venue || item.city, 'is-full'));

      body.append(head, lineupWrap, schedGrid);
    } else {
      // 【南青乐队 · 朱砂矿翠木刻版画套框典藏票】
      const frame = el('div', 'tk-wood-frame');

      const head = el('div', 'tk-head');

      const kicker = el('span', 'tk-kicker', item.subtitle || item.year);

      const seal = el('span', 'tk-seal-chop', item.seal || item.cityCode);

      head.append(kicker, seal);

      const hero = el('div', 'tk-hero');

      const artist = el('p', 'tk-artist', [item.creator, item.displaySub].filter(Boolean).join(' · '));

      const title = el('h3', 'tk-title', item.displayTitle || item.title || '');

      hero.append(artist, title);

      frame.append(head, hero, dateAndVenue(item));
      body.appendChild(frame);
    }

    // 3. 右侧：真实微孔撕裂线 + 专属副券 + 高密度矢量条形码
    const stub = el('div', 'tk-stub');

    const stubHead = el('div', 'tk-stub-head');
    const stubDate = el('strong', 'tk-stub-date', item.stubDate || item.date || item.year || 'LIVE');
    const stubDay = el('span', 'tk-stub-day', item.stubDay || item.cityCode || 'ADMIT');
    stubHead.append(stubDate, stubDay);

    const barcodeWrap = el('div', 'tk-barcode-wrap');
    barcodeWrap.appendChild(buildBarcode(`${item.title}-${item.date}-${item.serial}`));

    const serial = el('span', 'tk-serial', item.serial || `NO.${String(index + 1).padStart(4, '0')}`);

    stub.append(stubHead, barcodeWrap, serial);

    btn.append(art, body, stub);
    return btn;
  }

  window.HulabShelf.buildTicketStub = buildTicketStub;
})();
