// HULAB 首页脚本：同步站点资料、最新手记摘录与页尾生活拾遗点缀
(() => {
  'use strict';

  const siteCfg = window.SITE_CONFIG || {};
  const notesCfg = window.NOTES_CONFIG || {};
  const galleryCfg = window.GALLERY_CONFIG || {};
  const shelfCfg = window.SHELF_CONFIG || {};

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null && value !== '') {
      el.textContent = String(value);
    }
  };

  if (siteCfg.handle) {
    setText('hero-handle', siteCfg.handle);
  }
  if (siteCfg.name) {
    document.title = `${siteCfg.name} · 个人空间`;
  }

  const reposLink = document.getElementById('link-repos');
  if (reposLink && siteCfg.projects) reposLink.href = siteCfg.projects;

  const sourceLink = document.getElementById('link-source');
  if (sourceLink && siteCfg.source) sourceLink.href = siteCfg.source;

  // 1. 同步「纸上手记」最新文章与次新条目（若日后新增文章自动排入目录）
  const notes = Array.isArray(notesCfg.items) ? notesCfg.items : [];
  if (notes.length > 0) {
    const lead = notes[0];
    const leadHref = `./notes.html?post=${encodeURIComponent(lead.slug)}`;
    setText('lead-note-date', lead.date);
    const dateEl = document.getElementById('lead-note-date');
    if (dateEl && lead.date) {
      dateEl.setAttribute('datetime', String(lead.date).replace(/\./g, '-'));
    }

    const titleLink = document.getElementById('lead-note-link');
    if (titleLink) {
      titleLink.textContent = lead.title;
      titleLink.href = leadHref;
    }

    const moreLink = document.getElementById('lead-note-more');
    if (moreLink) moreLink.href = leadHref;

    // 若只有首篇默认站务文章，保留扉页润色过的长摘录；若写了新文章，则自动展示新文章摘要
    if (lead.slug !== 'hello-hulab' && lead.summary) {
      setText('lead-note-excerpt', lead.summary);
    }

    if (notes.length > 1) {
      const feed = document.getElementById('home-notes-feed');
      if (feed) {
        const list = document.createElement('div');
        list.className = 'more-notes-list';
        notes.slice(1, 4).forEach(item => {
          const row = document.createElement('a');
          row.className = 'more-note-item';
          row.href = `./notes.html?post=${encodeURIComponent(item.slug)}`;

          const t = document.createElement('span');
          t.className = 'more-note-title';
          t.textContent = item.title;

          const d = document.createElement('time');
          d.className = 'more-note-date';
          d.textContent = item.date || '';

          row.append(t, d);
          list.appendChild(row);
        });
        feed.appendChild(list);
      }
    }
  }

  // 2. 同步页尾「窗边浮光」两帧小印样（跳过扉页已展示的日落图，避免同页重复）
  const photos = Array.isArray(galleryCfg.items) ? galleryCfg.items : [];
  const miniPrintsEl = document.getElementById('home-mini-prints');
  if (miniPrintsEl && photos.length > 0) {
    const heroSrc = document.getElementById('hero-plate-img')?.getAttribute('src') || '';
    const sidePhotos = photos.filter(p => p?.image && p.image !== heroSrc).slice(0, 2);
    if (sidePhotos.length > 0) {
      miniPrintsEl.textContent = '';
      sidePhotos.forEach(photo => {
        const a = document.createElement('a');
        a.className = 'mini-print';
        a.href = './gallery.html';

        const frame = document.createElement('div');
        frame.className = 'mini-print-frame';
        const img = document.createElement('img');
        img.src = photo.image;
        img.alt = '';
        img.width = 280;
        img.height = 210;
        img.loading = 'lazy';
        img.decoding = 'async';
        frame.appendChild(img);

        const title = document.createElement('span');
        title.className = 'mini-print-title';
        title.textContent = photo.title || '';

        const meta = document.createElement('span');
        meta.className = 'mini-print-meta';
        const metaParts = [photo.location, String(photo.meta || '').split(' · ')[0]].filter(Boolean);
        meta.textContent = metaParts.join('，');

        a.append(frame, title, meta);
        miniPrintsEl.appendChild(a);
      });
    }
  }

  // 3. 同步页尾「夜里拾音」三张精选唱片随记（仅作生活气息点缀）
  const albums = Array.isArray(shelfCfg.categories?.albums?.items)
    ? shelfCfg.categories.albums.items
    : [];
  const listeningEl = document.getElementById('home-listening-list');
  if (listeningEl && albums.length >= 3) {
    // 优先挑选不同音乐人的代表作，避免同一音乐人连排三行
    const seenCreators = new Set();
    const picked = [];
    for (const album of albums) {
      if (!album?.cover || !album?.title) continue;
      if (!seenCreators.has(album.creator)) {
        seenCreators.add(album.creator);
        picked.push(album);
      }
      if (picked.length === 3) break;
    }

    if (picked.length === 3) {
      listeningEl.textContent = '';
      picked.forEach(album => {
        const li = document.createElement('li');
        li.className = 'listening-item';

        const link = document.createElement('a');
        link.className = 'listening-link';
        link.href = './shelf.html';

        const img = document.createElement('img');
        img.className = 'listening-cover';
        img.src = album.cover;
        img.alt = '';
        img.width = 48;
        img.height = 48;
        img.loading = 'lazy';
        img.decoding = 'async';

        const body = document.createElement('div');
        body.className = 'listening-body';

        const work = document.createElement('span');
        work.className = 'listening-work';
        work.textContent = `${album.title} `;

        const artist = document.createElement('span');
        artist.className = 'listening-artist';
        artist.textContent = `/ ${album.creator}`;
        work.appendChild(artist);

        const quote = document.createElement('p');
        quote.className = 'listening-quote';
        quote.textContent = album.note || '';

        body.append(work, quote);
        link.append(img, body);
        li.appendChild(link);
        listeningEl.appendChild(li);
      });
    }
  }
})();
