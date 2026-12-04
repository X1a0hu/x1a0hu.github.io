// 浮光（纸本摄影画册）逻辑：分类筛选、错落装裱画页渲染与展墙灯箱预览
(() => {
  'use strict';

  const siteConfig = window.SITE_CONFIG || {};
  const galleryConfig = window.GALLERY_CONFIG || {};
  const items = Array.isArray(galleryConfig.items) ? galleryConfig.items : [];

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) el.textContent = value;
  };

  const siteName = siteConfig.name || 'HULAB';
  setText('gallery-title', galleryConfig.title || '浮光');
  setText('gallery-subtitle', galleryConfig.subtitle);
  document.title = `${galleryConfig.title || '浮光'} · ${siteName}`;

  const months = [...new Set(items.map(item => String(item.date || '').match(/^\d{4}\.\d{2}/)?.[0]).filter(Boolean))].sort();
  const dateRange = months.length > 1 ? `${months[0]} 至 ${months[months.length - 1]}` : months[0];
  const totalPhotos = items.reduce((sum, item) => {
    const len = Array.isArray(item.images) && item.images.length > 0 ? item.images.length : (item.image ? 1 : 0);
    return sum + len;
  }, 0);
  const countSummary = totalPhotos > items.length
    ? `${items.length} 组画页（共 ${totalPhotos} 幅）`
    : `${items.length} 幅画页`;
  setText('archive-range', [dateRange, countSummary].filter(Boolean).join('，'));

  const nowCard = document.getElementById('now-card');
  const nowStatus = galleryConfig.nowStatus;
  if (nowCard) {
    if (!nowStatus || nowStatus.enabled === false) {
      nowCard.hidden = true;
    } else {
      nowCard.hidden = false;
      setText('now-badge', String(nowStatus.badge || '近况').split(' · ')[0]);
      setText('now-text', nowStatus.text);
      setText('now-time', nowStatus.updatedAt);
    }
  }

  const gridEl = document.getElementById('gallery-grid');
  const filterBarEl = document.getElementById('filter-bar');
  const countEl = document.getElementById('gallery-count');

  const dialog = document.getElementById('lightbox-dialog');
  const lbIndex = document.getElementById('lightbox-index');
  const lbSubcount = document.getElementById('lightbox-subcount');
  const lbLiveBtn = document.getElementById('lightbox-live-btn');
  const lbClose = document.getElementById('lightbox-close');
  const lbPrev = document.getElementById('lightbox-prev');
  const lbNext = document.getElementById('lightbox-next');
  const lbMediaWrap = document.getElementById('lightbox-media-wrap');
  const lbImg = document.getElementById('lightbox-img');
  const lbVideo = document.getElementById('lightbox-video');
  const lbTitle = document.getElementById('lightbox-title');
  const lbNote = document.getElementById('lightbox-note');
  const lbDate = document.getElementById('lightbox-date');
  const lbDateWrap = document.getElementById('lightbox-date-wrap');
  const lbLoc = document.getElementById('lightbox-location');
  const lbLocWrap = document.getElementById('lightbox-location-wrap');
  const lbExif = document.getElementById('lightbox-exif');
  const lbExifWrap = document.getElementById('lightbox-exif-wrap');
  const lbThumbs = document.getElementById('lightbox-thumbs');

  let activeFilter = 'all';
  let filteredItems = [...items];
  let activeLightboxIndex = 0;
  let activeSubImageIndex = 0;
  let lastTriggerEl = null;

  const isLiveItem = item => Boolean(item?.liveVideo);
  const getItemImages = item => {
    if (Array.isArray(item?.images) && item.images.length > 0) return item.images;
    return item?.image ? [item.image] : [];
  };

  function renderFilters() {
    if (!filterBarEl) return;
    filterBarEl.textContent = '';

    const tags = ['all', ...new Set(items.map(i => i.tag).filter(Boolean))];
    if (tags.length <= 1) {
      filterBarEl.parentElement.hidden = true;
      return;
    }
    filterBarEl.parentElement.hidden = false;

    tags.forEach(tag => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = tag === activeFilter;
      btn.className = `filter-chip${isActive ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(isActive));

      const label = document.createElement('span');
      label.textContent = tag === 'all' ? '全部' : tag;

      const count = document.createElement('span');
      count.className = 'chip-count';
      const n = tag === 'all' ? items.length : items.filter(i => i.tag === tag).length;
      count.textContent = String(n);

      btn.append(label, count);
      btn.addEventListener('click', () => {
        activeFilter = tag;
        filteredItems = tag === 'all' ? [...items] : items.filter(i => i.tag === tag);
        renderFilters();
        renderPlates();
      });
      filterBarEl.appendChild(btn);
    });
  }

  function renderPlates() {
    if (!gridEl) return;
    gridEl.textContent = '';

    if (countEl) {
      countEl.textContent = `当前展示 ${filteredItems.length} 组影像`;
    }

    if (filteredItems.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = '该分类下暂无影像记录。';
      gridEl.appendChild(empty);
      return;
    }

    filteredItems.forEach((item, idx) => {
      const imgs = getItemImages(item);
      const coverSrc = imgs[0] || '';
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `plate-card${idx === 0 && filteredItems.length > 1 ? ' is-lead' : ''}`;
      card.setAttribute('aria-label', `展开查看画页：${item.title || `第 ${idx + 1} 幅`}`);

      const mat = document.createElement('div');
      mat.className = 'plate-mat';

      const media = document.createElement('div');
      media.className = 'plate-media';

      const img = document.createElement('img');
      img.className = 'plate-img';
      img.src = coverSrc;
      img.alt = '';
      img.width = 640;
      img.height = 480;
      img.loading = idx < 2 ? 'eager' : 'lazy';
      img.decoding = 'async';
      media.appendChild(img);

      if (isLiveItem(item)) {
        const video = document.createElement('video');
        video.className = 'plate-video';
        video.src = item.liveVideo;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'none';
        media.appendChild(video);

        card.addEventListener('pointerenter', e => {
          if (e.pointerType !== 'mouse') return;
          card.classList.add('is-live-playing');
          video.play().catch(() => {});
        });
        card.addEventListener('pointerleave', () => {
          card.classList.remove('is-live-playing');
          video.pause();
          video.currentTime = 0;
        });
      }

      mat.appendChild(media);

      const caption = document.createElement('div');
      caption.className = 'plate-caption';

      const header = document.createElement('div');
      header.className = 'plate-header';

      const num = document.createElement('span');
      num.className = 'plate-num';
      num.textContent = `No. ${String(idx + 1).padStart(2, '0')}`;
      header.appendChild(num);

      const badges = document.createElement('div');
      badges.className = 'plate-badges';
      if (imgs.length > 1) {
        const multi = document.createElement('span');
        multi.textContent = `组图 ${imgs.length} 幅`;
        badges.appendChild(multi);
      }
      if (isLiveItem(item)) {
        const live = document.createElement('span');
        live.textContent = '实况';
        badges.appendChild(live);
      }
      if (badges.childNodes.length > 0) {
        header.appendChild(badges);
      }

      const title = document.createElement('h2');
      title.className = 'plate-title';
      title.textContent = item.title || '';

      caption.append(header, title);

      if (item.note) {
        const note = document.createElement('p');
        note.className = 'plate-note';
        note.textContent = item.note;
        caption.appendChild(note);
      }

      const meta = document.createElement('p');
      meta.className = 'plate-meta';
      const dateStr = String(item.date || '').split(' · ')[0];
      [item.location, dateStr].filter(Boolean).forEach(part => {
        const sp = document.createElement('span');
        sp.textContent = part;
        meta.appendChild(sp);
      });
      if (item.meta) {
        const exif = document.createElement('span');
        exif.className = 'plate-exif';
        exif.textContent = String(item.meta).replace(/\s*·\s*/g, ' / ');
        meta.appendChild(exif);
      }
      caption.appendChild(meta);

      card.append(mat, caption);
      card.addEventListener('click', () => openLightbox(idx, card));
      gridEl.appendChild(card);
    });
  }

  function stopLightboxLive() {
    if (!lbVideo || !lbMediaWrap) return;
    lbMediaWrap.classList.remove('is-live-playing');
    lbLiveBtn?.classList.remove('is-active');
    lbLiveBtn?.setAttribute('aria-pressed', 'false');
    lbVideo.pause();
    lbVideo.hidden = true;
  }

  function updateLightboxView() {
    const item = filteredItems[activeLightboxIndex];
    if (!item) return;

    stopLightboxLive();
    const imgs = getItemImages(item);
    const currentSrc = imgs[activeSubImageIndex] || imgs[0] || '';

    if (lbImg) {
      lbImg.src = currentSrc;
      lbImg.alt = item.title || '画页大图';
    }

    if (lbIndex) {
      lbIndex.textContent = `${String(activeLightboxIndex + 1).padStart(2, '0')} / ${String(filteredItems.length).padStart(2, '0')}`;
    }

    if (lbSubcount) {
      if (imgs.length > 1) {
        lbSubcount.hidden = false;
        lbSubcount.textContent = `第 ${activeSubImageIndex + 1} / ${imgs.length} 幅`;
      } else {
        lbSubcount.hidden = true;
      }
    }

    if (lbLiveBtn && lbVideo) {
      if (isLiveItem(item) && activeSubImageIndex === 0) {
        lbLiveBtn.hidden = false;
        lbVideo.src = item.liveVideo;
      } else {
        lbLiveBtn.hidden = true;
        lbVideo.removeAttribute('src');
      }
    }

    setText('lightbox-title', item.title || '');
    setText('lightbox-note', item.note || '');

    const dateOnly = String(item.date || '').replace(/\s*·\s*/g, ' ');
    if (lbDateWrap) lbDateWrap.hidden = !dateOnly;
    setText('lightbox-date', dateOnly);

    if (lbLocWrap) lbLocWrap.hidden = !item.location;
    setText('lightbox-location', item.location || '');

    const cleanExif = String(item.meta || '').replace(/\s*·\s*/g, ' / ');
    if (lbExifWrap) lbExifWrap.hidden = !cleanExif;
    setText('lightbox-exif', cleanExif);

    if (lbPrev) lbPrev.disabled = filteredItems.length <= 1;
    if (lbNext) lbNext.disabled = filteredItems.length <= 1;

    if (lbThumbs) {
      lbThumbs.textContent = '';
      if (imgs.length > 1) {
        lbThumbs.hidden = false;
        imgs.forEach((src, sIdx) => {
          const tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = `thumb-btn${sIdx === activeSubImageIndex ? ' is-active' : ''}`;
          tBtn.setAttribute('aria-label', `切换到第 ${sIdx + 1} 幅`);
          const tImg = document.createElement('img');
          tImg.src = src;
          tImg.alt = '';
          tBtn.appendChild(tImg);
          tBtn.addEventListener('click', () => {
            activeSubImageIndex = sIdx;
            updateLightboxView();
          });
          lbThumbs.appendChild(tBtn);
        });
      } else {
        lbThumbs.hidden = true;
      }
    }
  }

  function openLightbox(index, triggerEl) {
    if (!dialog || !filteredItems[index]) return;
    lastTriggerEl = triggerEl || document.activeElement;
    activeLightboxIndex = index;
    activeSubImageIndex = 0;
    updateLightboxView();
    if (!dialog.open) dialog.showModal();
    lbClose?.focus();
  }

  function closeLightbox() {
    stopLightboxLive();
    if (dialog?.open) dialog.close();
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  function stepLightbox(delta) {
    if (filteredItems.length <= 1) return;
    activeLightboxIndex = (activeLightboxIndex + delta + filteredItems.length) % filteredItems.length;
    activeSubImageIndex = 0;
    updateLightboxView();
  }

  lbClose?.addEventListener('click', closeLightbox);
  lbPrev?.addEventListener('click', () => stepLightbox(-1));
  lbNext?.addEventListener('click', () => stepLightbox(1));

  lbLiveBtn?.addEventListener('click', () => {
    if (!lbVideo || !lbMediaWrap) return;
    const playing = lbMediaWrap.classList.toggle('is-live-playing');
    lbLiveBtn.classList.toggle('is-active', playing);
    lbLiveBtn.setAttribute('aria-pressed', String(playing));
    if (playing) {
      lbVideo.hidden = false;
      lbVideo.play().catch(() => {});
    } else {
      lbVideo.pause();
      lbVideo.hidden = true;
    }
  });

  dialog?.addEventListener('click', e => {
    if (e.target === dialog) closeLightbox();
  });

  dialog?.addEventListener('close', () => {
    stopLightboxLive();
  });

  window.addEventListener('keydown', e => {
    if (!dialog?.open) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepLightbox(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepLightbox(1);
    }
  });

  renderFilters();
  renderPlates();
})();
