if (window.galleryItems?.length) {
  initializeCommunityGallery(window.galleryItems, document.currentScript.src);
}

function initializeCommunityGallery(galleryItems, scriptUrl) {
  const section = document.querySelector('#testimonials-wall');
  const dialog = document.querySelector('.community-lightbox');
  const row = section.querySelector('.community-gallery__row');
  const filters = section.querySelector('.community-gallery__filters');
  const [left, right] = section.querySelectorAll('.community-gallery__arrows button');
  const close = dialog.querySelector('.community-lightbox__close');
  const previous = dialog.querySelector('.community-lightbox__previous');
  const next = dialog.querySelector('.community-lightbox__next');
  const stage = dialog.querySelector('.community-lightbox__media');
  const counter = dialog.querySelector('.community-lightbox__counter');
  const original = dialog.querySelector('a');
  const cart = document.querySelector('.cart-drawer');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktopPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const filterLabels = { all: 'All', story: 'Stories', linkedin: 'LinkedIn', testimonial: 'Customer Testimonials' };
  const badgeLabels = { story: 'Story', linkedin: 'LinkedIn', testimonial: 'Testimonial' };
  const typeCount = {};
  const pending = new Map();
  let filter = 'all';
  let fade;
  let drag;
  let suppressClick = false;
  let active;
  let opener;
  let swipe;
  let previewing;

  section.hidden = false;

  // Keep the supplied paths valid when the page is hosted in a subdirectory.
  const asset = (src) => new URL(src.replace(/^\//, ''), scriptUrl).href;
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.hidden) continue;
      pending.get(target)?.();
      pending.delete(target);
      observer.unobserve(target);
    }
  }, { root: row, rootMargin: '0px 360px' });

  function makeImage(item, src, loading = 'lazy') {
    const image = document.createElement('img');
    image.alt = item.alt;
    image.width = item.width;
    image.height = item.height;
    image.loading = loading;
    image.decoding = 'async';
    image.draggable = false;
    return { image, load: () => { image.src = asset(src); } };
  }

  function makeVideo(item) {
    const video = document.createElement('video');
    video.preload = 'none';
    video.playsInline = true;
    video.defaultMuted = true;
    video.muted = true;
    video.poster = asset(item.poster);
    video.src = asset(item.src);
    video.setAttribute('aria-label', item.alt);
    return video;
  }

  const cards = galleryItems.map((item, index) => {
    const number = typeCount[item.type] = (typeCount[item.type] ?? 0) + 1;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'community-gallery__card';
    card.style.setProperty('--community-ratio', item.width / item.height);
    card.setAttribute('aria-haspopup', 'dialog');
    const label = { linkedin: 'LinkedIn post', story: 'story', testimonial: 'customer testimonial' }[item.type];
    card.setAttribute('aria-label', item.media === 'video' ? 'Play story video' : `Open ${label} ${number}`);

    const preview = document.createElement('span');
    preview.className = 'community-gallery__preview';
    card.append(preview);
    if (badgeLabels[item.type]) {
      const badge = document.createElement('span');
      badge.className = 'community-gallery__badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = badgeLabels[item.type];
      if (item.type === 'linkedin') {
        badge.insertAdjacentHTML('afterbegin', '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="1" width="14" height="14" rx="2" fill="currentColor"/><path d="M4.4 7.1v5m0-7.5v.2m3.2 7.3v-5m0 2a2 2 0 0 1 4 0v3" fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round"/></svg>');
      }
      card.append(badge);
    }
    row.append(card);
    const entry = { item, card, failed: false };

    const hydrate = () => {
      preview.classList.add('is-loading');
      const { image, load } = makeImage(item, item.media === 'video' ? item.poster : item.src);
      image.addEventListener('load', () => {
        preview.classList.remove('is-loading');
        preview.classList.add('is-loaded');
      }, { once: true });
      image.addEventListener('error', () => {
        entry.failed = true;
        card.hidden = true;
        updateScroll();
        if (dialog.open) {
          if (active === entry) move(1);
          else updateViewerControls();
        }
      }, { once: true });
      preview.append(image);
      load();
    };
    if (index < 10) hydrate();
    else {
      pending.set(card, hydrate);
      observer.observe(card);
    }

    if (item.media === 'video') {
      card.insertAdjacentHTML('beforeend', '<span class="community-gallery__play" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 16 16"><path d="M5 3.5 12 8l-7 4.5Z" fill="currentColor"/></svg></span>');
      let video;
      card.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse' || !desktopPointer.matches || reducedMotion.matches || drag || dialog.open) return;
        if (!video) {
          video = makeVideo(item);
          video.loop = true;
          video.setAttribute('aria-hidden', 'true');
          preview.append(video);
        }
        previewing = { card, video };
        card.classList.add('is-previewing');
        video.play().catch(() => card.classList.remove('is-previewing'));
      });
      card.addEventListener('pointerleave', stopPreview);
    }
    card.addEventListener('click', () => open(entry));
    return entry;
  });

  const visibleCards = () => cards.filter(({ card }) => !card.hidden);

  for (const [type, label] of Object.entries(filterLabels)) {
    if (type !== 'all' && !typeCount[type]) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed', String(type === filter));
    button.addEventListener('click', () => {
      if (type === filter) return;
      filter = type;
      for (const tab of filters.children) tab.setAttribute('aria-pressed', String(tab === button));
      for (const entry of cards) entry.card.hidden = entry.failed || (type !== 'all' && entry.item.type !== type);
      row.scrollTo({ left: 0, behavior: 'instant' });
      updateScroll();
      fade?.cancel();
      if (!reducedMotion.matches) fade = row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    });
    filters.append(button);
  }

  function updateScroll() {
    const distance = row.scrollWidth - row.clientWidth;
    left.disabled = row.scrollLeft <= 1;
    right.disabled = distance - row.scrollLeft <= 1;
  }

  function scrollCards(direction, step = 3) {
    const showing = visibleCards();
    if (!showing.length) return;
    const first = showing[0].card.offsetLeft;
    const offsets = showing.map(({ card }) => card.offsetLeft - first);
    const current = offsets.reduce((nearest, offset, index) =>
      Math.abs(row.scrollLeft - offset) < Math.abs(row.scrollLeft - offsets[nearest]) ? index : nearest, 0);
    const target = Math.max(0, Math.min(offsets.length - 1, current + direction * step));
    row.scrollTo({ left: offsets[target], behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }

  left.addEventListener('click', () => scrollCards(-1));
  right.addEventListener('click', () => scrollCards(1));
  row.addEventListener('scroll', updateScroll, { passive: true });
  new ResizeObserver(updateScroll).observe(row);
  row.addEventListener('keydown', (event) => {
    if (event.target !== row || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    scrollCards(event.key === 'ArrowLeft' ? -1 : 1, 1);
  });

  row.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    suppressClick = false;
    drag = { id: event.pointerId, x: event.clientX, start: row.scrollLeft };
  });
  row.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    if (!suppressClick && Math.abs(dx) < 6) return;
    if (!suppressClick) {
      row.setPointerCapture(event.pointerId);
      row.classList.add('is-dragging');
      suppressClick = true;
      stopPreview();
    }
    row.scrollLeft = drag.start - dx;
  });
  function finishDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag = undefined;
    row.classList.remove('is-dragging');
  }
  window.addEventListener('pointerup', finishDrag);
  window.addEventListener('pointercancel', finishDrag);
  row.addEventListener('lostpointercapture', finishDrag);
  row.addEventListener('click', (event) => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);

  function stopPreview() {
    if (!previewing) return;
    previewing.video.pause();
    previewing.card.classList.remove('is-previewing');
    previewing = undefined;
  }

  function clearStage() {
    const video = stage.querySelector('video');
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    stage.replaceChildren();
  }

  function updateViewerControls() {
    const showing = visibleCards();
    const index = showing.indexOf(active);
    counter.textContent = index >= 0 ? `${index + 1} / ${showing.length}` : '';
    previous.disabled = next.disabled = showing.length <= 1;
    return { showing, index };
  }

  function show(entry) {
    clearStage();
    active = entry;
    const { item } = entry;
    stage.style.setProperty('--community-ratio', item.width / item.height);
    if (item.media === 'video') {
      const video = makeVideo(item);
      video.controls = true;
      video.autoplay = true;
      stage.replaceChildren(video);
    } else {
      const { image, load } = makeImage(item, item.src, 'eager');
      stage.append(image);
      load();
    }
    original.hidden = !item.href;
    if (item.href) original.href = item.href;
    else original.removeAttribute('href');

    const { showing, index } = updateViewerControls();
    for (const offset of [-1, 1]) {
      const neighbor = showing[(index + offset + showing.length) % showing.length]?.item;
      if (neighbor && neighbor !== item) new Image().src = asset(neighbor.poster ?? neighbor.src);
    }
  }

  function open(entry) {
    if (cart.open || document.querySelector('.community-lightbox[open]')) return;
    stopPreview();
    opener = entry.card;
    show(entry);
    dialog.showModal();
    close.focus();
  }

  function dismiss(restoreFocus = true) {
    if (!dialog.open) return;
    clearStage();
    dialog.close();
    active = swipe = undefined;
    if (restoreFocus) (opener.hidden ? row : opener).focus({ preventScroll: true });
  }

  function move(direction) {
    const showing = visibleCards();
    if (!showing.length) {
      dismiss();
      return;
    }
    const index = showing.indexOf(active);
    show(showing[(index + direction + showing.length) % showing.length]);
  }

  close.addEventListener('click', () => dismiss());
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  new MutationObserver(() => {
    if (cart.open) dismiss(false);
  }).observe(cart, { attributes: true, attributeFilter: ['open'] });
  dialog.addEventListener('keydown', (event) => {
    if (event.target.closest('video')) return; // Keep native playback controls intact.
    if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.key === 'Tab' && active?.item.media !== 'video') {
      const focusable = [...dialog.querySelectorAll('button:enabled, a[href]:not([hidden])')];
      const from = event.shiftKey ? focusable[0] : focusable.at(-1);
      const to = event.shiftKey ? focusable.at(-1) : focusable[0];
      if (document.activeElement === from) {
        event.preventDefault();
        to.focus();
      }
    }
  });

  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const video = event.target.closest('video');
    // Leave the bottom of the video available to its native playback controls.
    if (video && event.clientY >= video.getBoundingClientRect().bottom - 56) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointerup', (event) => {
    if (event.pointerId !== swipe?.id) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  });
  stage.addEventListener('lostpointercapture', () => { swipe = undefined; });
  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    fade?.cancel();
    stopPreview();
  });
}
