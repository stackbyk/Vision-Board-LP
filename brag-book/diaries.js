(() => {
  // TODO: Update type to reel or carousel when the posts have been sorted.
  const diaries = [
    { code: 'DYhMBltjx57', type: 'post' },
    { code: 'DYepjIfxbNn', type: 'post' },
    { code: 'DYkmA1uoN12', type: 'post' },
    { code: 'DY14aDqIZXg', type: 'post' },
    { code: 'DY4fd-5vAvL', type: 'post' },
    { code: 'DZNBXCJj5ar', type: 'post' },
    { code: 'DZZx5PPPJ7S', type: 'post' },
    { code: 'DZhsFi3vw8W', type: 'post' },
    { code: 'DZphFuuT7Tk', type: 'post' },
    { code: 'DZpjzcNz_z8', type: 'post' },
    { code: 'DaFuNfNhatv', type: 'post' },
    { code: 'Da0FlMrPl6o', type: 'post' },
    { code: 'DbssIMYv-pf', type: 'post' },
    { code: 'Dd86Z05D4Mw', type: 'post' },
  ];

  const row = document.querySelector('.diaries__row');
  const filters = document.querySelector('.diaries__filters');
  const [scrollLeft, scrollRight] = document.querySelectorAll('.diaries__scroll-controls button');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const types = { reel: 'Reels', carousel: 'Carousels', post: 'Posts' };
  const labels = { reel: 'Reel', carousel: 'Carousel' };
  let drag;
  let suppressClick = false;
  let fade;

  // Leave loaded frames mounted when other filters are selected.
  const pendingEmbeds = new Map();

  function loadPending(card) {
    const load = pendingEmbeds.get(card);
    if (!load) return;
    pendingEmbeds.delete(card);
    observer.unobserve(card);
    load();
  }

  function loadRemaining() {
    for (const card of pendingEmbeds.keys()) loadPending(card);
  }

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting && !target.hidden) loadPending(target);
    }
  }, { root: null, rootMargin: '0px 800px' });

  const cards = diaries.map(({ code, type }, index) => {
    const permalink = `https://www.instagram.com/p/${encodeURIComponent(code)}/`;
    const card = document.createElement('article');
    card.className = 'diaries__card';

    const embed = document.createElement('div');
    embed.className = 'diaries__embed';
    const iframe = document.createElement('iframe');
    iframe.title = `Instagram post ${index + 1} on the Brag Book`;
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('scrolling', 'no');
    iframe.setAttribute('allowtransparency', 'true');
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    if (index < 4) iframe.src = `${permalink}embed/`;
    else iframe.loading = 'lazy';
    embed.append(iframe);
    card.append(embed);
    if (labels[type]) {
      const badge = document.createElement('span');
      badge.className = 'diaries__badge';
      badge.textContent = labels[type];
      card.append(badge);
    }

    const link = document.createElement('a');
    link.className = 'diaries__permalink';
    link.href = permalink;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View on Instagram ↗';
    link.setAttribute('aria-label', `View post ${index + 1} on Instagram (opens in a new tab)`);
    link.draggable = false;
    card.append(link);
    row.append(card);

    if (index >= 4) {
      pendingEmbeds.set(card, () => { iframe.src = `${permalink}embed/`; });
      observer.observe(card);
    }
    return { card, type };
  });

  const presentTypes = Object.keys(types).filter((type) => diaries.some((entry) => entry.type === type));
  if (presentTypes.length > 1) {
    filters.hidden = false;
    for (const type of ['all', ...presentTypes]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = type === 'all' ? 'All' : types[type];
      button.setAttribute('aria-pressed', String(type === 'all'));
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-pressed') === 'true') return;
        for (const tab of filters.children) tab.setAttribute('aria-pressed', String(tab === button));
        for (const entry of cards) entry.card.hidden = type !== 'all' && entry.type !== type;
        row.scrollLeft = 0;
        updateScrollControls();

        fade?.cancel();
        if (!reducedMotion.matches) {
          fade = row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        }
      });
      filters.append(button);
    }
  }

  function scrollCard(direction) {
    loadRemaining();
    const card = row.querySelector('.diaries__card:not([hidden])');
    if (!card) return;
    const stride = card.offsetWidth + parseFloat(getComputedStyle(row).columnGap);
    row.scrollBy({ left: direction * stride, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }

  function updateScrollControls() {
    scrollLeft.disabled = row.scrollLeft <= 1;
    scrollRight.disabled = row.scrollWidth - row.clientWidth - row.scrollLeft <= 1;
  }

  scrollLeft.addEventListener('click', () => scrollCard(-1));
  scrollRight.addEventListener('click', () => scrollCard(1));
  row.addEventListener('scroll', updateScrollControls, { passive: true });
  row.addEventListener('scroll', loadRemaining, { passive: true, once: true });
  new ResizeObserver(updateScrollControls).observe(row);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) fade?.cancel();
  });

  // Leave iframe interactions native. Mouse drags start on the row or card chrome.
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
})();
