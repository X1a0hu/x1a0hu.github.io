(() => {
  'use strict';

  const { el, itemFormats, createCoverImg, getSpineInk, appendFormatBadges, buildTicketStub } = window.HulabShelf;
  const SPINE_MAP = { cds: 'cd', tapes: 'tape', dvd: 'dvd', spines: 'book' };
  const isWhiteVinyl = (item, filter) => filter !== 'black-vinyl' && itemFormats(item).includes('white-vinyl');

  function buildActiveJacket(item, activeCategory) {
    const isPoster = activeCategory === 'movies' || activeCategory === 'tv' || activeCategory === 'books';
    const wrap = el('div', `active-jacket${isPoster ? ' is-poster' : ''}`);

    const img = createCoverImg(item, activeCategory, 'art-img', true);

    const cap = el('div', 'jacket-caption');
    const t = el('p', 'jacket-title', item.title || '');
    const c = el('p', 'jacket-creator', item.creator || '');
    cap.append(t, c);

    wrap.append(img, cap);
    return wrap;
  }

  function hasCJK(str) {
    return /[\u4e00-\u9fff]/.test(String(str || ''));
  }

  // 构建侧脊元素（CDs / Tapes / DVD / 书脊）
  function buildSpineElement(item, index, spineType, activeCategory) {
    const btn = document.createElement('button');
    const typoClasses = ['', 'typo-serif', 'typo-upper', 'typo-italic', 'typo-serif'];
    const typoClass = typoClasses[index % typoClasses.length];
    btn.type = 'button';
    btn.className = `spine-item spine-${spineType}${typoClass ? ` ${typoClass}` : ''}`;
    btn.dataset.idx = String(index);

    const paperColor = item.color || '#1f2937';
    const paperInk = getSpineInk(paperColor);

    if (spineType === 'cd') {
      const paper = el('div', 'case-paper');
      paper.style.background = paperColor;
      paper.style.color = paperInk;

      const artTop = el('div', 'cd-art-top');
      artTop.appendChild(createCoverImg(item, activeCategory, '', index < 10));

      const textWrap = el('div', 'cd-text');

      const artistText = String(item.creator || '');
      const titleText = String(item.title || '');
      const artist = el('span', 'cd-artist', artistText);

      const title = el('span', 'cd-title', titleText);

      // 根据中英文字符视觉长度自适应字号，避免超长专辑名在侧脊首尾被裁切
      const visualLen = str => [...str].reduce((n, ch) => n + (/[\u4e00-\u9fff]/.test(ch) ? 1.55 : 0.72), 0);
      const totalLen = visualLen(artistText) + visualLen(titleText);
      if (totalLen > 24) {
        artist.style.fontSize = '9px';
        title.style.fontSize = '10px';
        textWrap.style.gap = '4px';
      } else if (totalLen > 17) {
        artist.style.fontSize = '10px';
        title.style.fontSize = '11px';
        textWrap.style.gap = '5px';
      }

      textWrap.append(artist, title);

      const cat = el('span', 'cd-cat', item.year || 'CD');

      paper.append(artTop, textWrap, cat);
      btn.appendChild(paper);
      return btn;
    }

    if (spineType === 'tape') {
      const paper = el('div', 'case-paper');
      paper.style.background = paperColor;
      paper.style.color = paperInk;

      const artistText = String(item.creator || '');
      const artist = el('span', 'tape-artist');
      const isArtistCJK = hasCJK(artistText);
      const artistLen = artistText.length;
      if (isArtistCJK) {
        artist.style.fontSize = artistLen >= 6 ? '18px' : artistLen >= 4 ? '22px' : '26px';
      } else {
        artist.style.fontSize = artistLen >= 16 ? '13.5px' : artistLen >= 11 ? '17.5px' : artistLen >= 9 ? '21px' : '25px';
      }
      artist.textContent = artistText;

      const titleText = String(item.title || '');
      const titleIsCJK = hasCJK(titleText);
      const title = el('div', `tape-title${titleIsCJK ? ' is-cjk' : ''}${titleIsCJK && titleText.length >= 5 ? ' is-long' : ''}`);
      if (!titleIsCJK && titleText.indexOf(' ') === -1 && titleText.length >= 8) {
        title.style.fontSize = '8px';
      }
      title.textContent = titleText;

      const artBottom = el('div', 'tape-art-bottom');
      artBottom.appendChild(createCoverImg(item, activeCategory, '', index < 10));

      paper.append(artist, title, artBottom);
      btn.appendChild(paper);
      return btn;
    }

    btn.style.background = `linear-gradient(180deg, ${paperColor} 0%, color-mix(in srgb, ${paperColor} 76%, #000) 100%)`;

    const bgCover = createCoverImg(item, activeCategory, 'spine-bg', index < 8);
    bgCover.setAttribute('aria-hidden', 'true');
    btn.appendChild(bgCover);

    if (spineType === 'dvd') {
      const dvdHead = el('span', 'dvd-header', 'DVD');
      btn.appendChild(dvdHead);
    }

    const inner = el('div', 'spine-inner');

    if (spineType === 'book') {
      const thumbWrap = el('div', 'spine-thumb');
      thumbWrap.appendChild(createCoverImg(item, activeCategory, '', index < 8));
      inner.appendChild(thumbWrap);
    }

    const textWrap = el('div', 'spine-text');

    const titleSpan = el('span', 'spine-title', item.title || '');

    const creatorSpan = el('span', 'spine-creator', item.creator || '');

    textWrap.append(titleSpan, creatorSpan);

    const foot = el('span', 'spine-foot');
    foot.style.color = item.accent || '#ffffff';
    foot.textContent = spineType === 'dvd' ? 'HD' : String(item.year || '').slice(-2);

    inner.append(textWrap, foot);
    btn.appendChild(inner);
    return btn;
  }

  // Preserve the focused button and the rest of the rack on selection changes.
  function updateStage(mediaStage, { items, index, kind, filter, look }, showJacket) {
    const item = items[index];
    if (!item) return;
    if (SPINE_MAP[look.id]) {
      mediaStage.querySelector('.active-jacket')?.remove();
      const spine = mediaStage.querySelector(`[data-idx="${index}"]`);
      const rack = spine.parentElement;
      if (showJacket) {
        spine.after(buildActiveJacket(item, kind));
      }
      if (rack.scrollWidth > rack.clientWidth) {
        const end = showJacket ? spine.nextElementSibling : spine;
        const right = end.offsetLeft + end.offsetWidth + 8;
        const left = spine.offsetLeft - 8;
        if (left < rack.scrollLeft) rack.scrollLeft = left;
        else if (right > rack.scrollLeft + rack.clientWidth) rack.scrollLeft = right - rack.clientWidth;
      }
    }
    if (look.id !== 'spin') return;
    const white = isWhiteVinyl(item, filter);
    const badge = el('span', `spin-spec-badge ${white ? 'is-white' : 'is-black'}`,
      `${white ? '白胶' : '黑胶'} · 33⅓ RPM`);
    const sleeve = el('div', 'spin-sleeve');
    sleeve.append(createCoverImg(item, kind, 'art-img', true));
    const record = el('div', `spin-record${white ? ' is-white-vinyl' : ''}`);
    const label = el('div', 'spin-label');
    label.style.background = item.accent || 'var(--accent)';
    label.append(createCoverImg(item, kind, '', true), el('div', 'spin-hole'));
    record.append(label);
    const platter = mediaStage.querySelector('.platter-zone');
    platter.setAttribute('aria-hidden', 'true');
    platter.replaceChildren(badge, sleeve, record, el('div', 'spin-tonearm'));
  }

  function ticketStage(visibleItems, activeLook) {
    if (activeLook === 'stubs') {
      const grid = el('div', 'tickets-grid');
      visibleItems.forEach((item, idx) => grid.appendChild(buildTicketStub(item, idx)));
      return grid;
    }

    if (activeLook === 'timeline') {
      const list = el('div', 'ticket-timeline');
      visibleItems.forEach((item, idx) => {
        const row = el('button', 'timeline-row');
        row.dataset.idx = String(idx);

        const dateCol = el('div', 'timeline-date', item.date || item.year || '—');

        const dot = el('span', 'timeline-dot');
        dot.style.background = item.accent || 'var(--accent)';

        const body = el('div', 'timeline-body');

        const head = el('div', 'timeline-head');
        const title = el('strong', 'timeline-title', item.title || '');
        const artist = el('span', 'timeline-artist', item.creator || '');
        head.append(title, artist);
        if (item.isSample) {
          const sp = el('span', 'ticket-sample-pill is-inline', '示例');
          head.appendChild(sp);
        }

        const place = el('p', 'timeline-place', [item.city, item.venue, item.seat, item.price].filter(Boolean).join(' · '));

        const note = el('p', 'timeline-note', item.note || '');

        body.append(head, place, note);
        row.append(dateCol, dot, body);
        list.appendChild(row);
      });
      return list;
    }

    // 演出海报墙 wall
    const grid = el('div', 'media-grid is-ticket-wall');
    visibleItems.forEach((item, idx) => {
      const card = el('button', 'grid-card');
      card.dataset.idx = String(idx);

      const artWrap = el('div', 'art-wrap is-ticket-card');
      artWrap.style.background = item.color || 'var(--g200)';
      if (item.cover || item.photo || item.ticketArt) {
        const wallBg = createCoverImg(item, 'tickets', 'ticket-wall-bg', idx < 6);
        wallBg.setAttribute('aria-hidden', 'true');
        artWrap.appendChild(wallBg);
        artWrap.appendChild(createCoverImg(item, 'tickets', 'art-img', idx < 6));
      }

      const stamp = el('span', 'ticket-wall-badge', item.date || item.year || 'LIVE');
      artWrap.appendChild(stamp);

      const meta = el('div', 'grid-meta');
      const t = el('p', 'grid-title', item.title || '');
      const sub = el('p', 'grid-sub', [item.creator, item.city].filter(Boolean).join(' · '));
      meta.append(t, sub);

      card.append(artWrap, meta);
      grid.appendChild(card);
    });
    return grid;
  }

  function spinStage(visibleItems, activeCategory, filter) {
    const stage = el('div', 'turntable-stage');
    const platter = el('div', 'platter-zone');
    const picker = el('div', 'spin-picker');
    visibleItems.forEach((item, idx) => {
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      const thumbWhite = isWhiteVinyl(item, filter);
      tBtn.className = 'spin-thumb-btn';
      tBtn.dataset.idx = String(idx);
      tBtn.title = `#${idx + 1} ${item.title} (${thumbWhite ? '白胶' : '黑胶'})`;
      tBtn.setAttribute('aria-label', tBtn.title);
      tBtn.appendChild(createCoverImg(item, activeCategory, 'art-img', idx < 8));

      const dot = el('span', `spin-thumb-dot ${thumbWhite ? 'is-white' : 'is-black'}`);
      dot.setAttribute('aria-hidden', 'true');
      tBtn.appendChild(dot);
      picker.appendChild(tBtn);
    });

    stage.append(platter, picker);
    return stage;
  }

  function playerStage(visibleItems, activeCategory) {
    const grid = el('div', 'media-grid is-player-grid');
    visibleItems.forEach((item, idx) => {
      const card = el('button', 'player-card');
      card.dataset.idx = String(idx);

      const thumbWrap = el('div', 'player-thumb');
      thumbWrap.appendChild(createCoverImg(item, activeCategory, 'art-img', idx < 6));

      const info = el('div', 'player-info');
      const title = el('p', 'grid-title', item.title || '');
      const sub = el('p', 'grid-sub', `${item.creator || ''} · ${item.year || ''}`);
      const bar = el('div', 'player-bar');
      const fill = el('span', 'player-bar-fill');
      fill.style.width = `${45 + ((idx * 17) % 45)}%`;
      fill.style.background = item.color || 'var(--ink)';
      bar.appendChild(fill);

      info.append(title, sub, bar);
      card.append(thumbWrap, info);
      grid.appendChild(card);
    });
    return grid;
  }

  function gridStage(visibleItems, activeCategory, activeLook, filter) {
    const grid = el('div', `media-grid${activeLook === 'vinyl' ? ' is-vinyl-grid' : activeLook === 'scenes' ? ' is-scenes-grid' : ''}`);

    const isPosterRatio = (activeCategory === 'movies' || activeCategory === 'tv' || activeCategory === 'books') && activeLook === 'covers';
    const isBook3D = activeLook === 'books';
    const isVhs = activeLook === 'vhs';
    const isScene = activeLook === 'scenes';

    visibleItems.forEach((item, idx) => {
      const card = el('button', 'grid-card');
      card.dataset.idx = String(idx);

      const artWrap = el('div', `art-wrap${isPosterRatio ? ' is-poster' : ''}${isBook3D ? ' is-book3d' : ''}${isVhs ? ' is-vhs' : ''}${isScene ? ' is-scene' : ''}`);

      if (isVhs) {
        const banner = el('div', 'vhs-banner');
        banner.innerHTML = '<span>VHS</span><span>HI-FI</span>';
        artWrap.appendChild(banner);
      }

      artWrap.appendChild(createCoverImg(item, activeCategory, 'art-img', idx < 8));

      if (activeLook === 'vinyl') {
        const isWhite = isWhiteVinyl(item, filter);
        const sleeveWrap = el('div', 'vinyl-sleeve-wrap');
        const disc = el('div', `vinyl-disc${isWhite ? ' is-white-vinyl' : ''}`);
        disc.style.setProperty('--disc-accent', item.accent || '#ffd60a');
        const discLabel = el('div', 'vinyl-disc-label');
        discLabel.appendChild(createCoverImg(item, activeCategory, '', idx < 6));
        disc.appendChild(discLabel);
        sleeveWrap.append(artWrap, disc);
        card.appendChild(sleeveWrap);
      } else {
        card.appendChild(artWrap);
      }

      const meta = el('div', 'grid-meta');
      const title = el('p', 'grid-title', item.title || '');
      const sub = el('p', 'grid-sub', item.creator || '');
      meta.append(title, sub);

      const fmts = itemFormats(item);
      if (fmts.length > 0) {
        const badges = el('div', 'grid-formats');
        const displayFmts = activeLook === 'vinyl'
          ? fmts.filter(f => f === 'black-vinyl' || f === 'white-vinyl' || f === 'color-vinyl')
          : fmts;
        appendFormatBadges(badges, displayFmts.length > 0 ? displayFmts : fmts, true);
        meta.appendChild(badges);
      }

      card.appendChild(meta);
      grid.appendChild(card);
    });
    return grid;
  }

  function renderStage(mediaStage, view) {
    const { items: visibleItems, kind: activeCategory, look, filter } = view;
    const activeLook = look.id;
    mediaStage.replaceChildren();
    if (!visibleItems.length) {
      const empty = el('div', 'shelf-empty');
      const clear = el('button', 'seg-btn', '清除筛选');
      clear.dataset.clear = '';
      empty.append(el('p', '', '没有找到匹配的作品。'), clear);
      mediaStage.append(empty);
      return;
    }

    if (activeCategory === 'tickets') {
      mediaStage.append(ticketStage(visibleItems, activeLook));
    } else if (SPINE_MAP[activeLook]) {
      const rack = el('div', 'shelf-rack');
      visibleItems.forEach((item, idx) => {
        rack.appendChild(buildSpineElement(item, idx, SPINE_MAP[activeLook], activeCategory));
      });
      mediaStage.append(rack);
    } else if (activeLook === 'spin') {
      mediaStage.append(spinStage(visibleItems, activeCategory, filter));
    } else if (activeLook === 'player') {
      mediaStage.append(playerStage(visibleItems, activeCategory));
    } else {
      mediaStage.append(gridStage(visibleItems, activeCategory, activeLook, filter));
    }
  }

  Object.assign(window.HulabShelf, { renderStage, updateStage, SPINE_MAP });
})();
