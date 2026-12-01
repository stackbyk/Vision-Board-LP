(() => {
  const testimonials = [
    {
      name: 'Nikita Singh',
      role: 'Founder, Aam Pannaa Creations & Author',
      quote: "For the longest time, the word 'brag' felt loud or boastful. The Brag Book changed that- creating space for self-appreciation without guilt, and reminding me that celebrating the smallest wins counts just as much as major milestones.",
    },
    {
      name: 'Amruta Shah',
      role: 'Staff Software Engineer, Walmart',
      quote: 'In a world that constantly pushes us toward the next goal, it’s easy to forget how far we’ve come. This journal creates a space to pause, celebrate achievements, build self-awareness, and become our own biggest advocates.',
    },
    {
      name: 'Rashmi Singh',
      role: 'Development Sector & EdTech Leader',
      quote: 'Growth deserves to be seen, not just achieved. Attending Shraddha’s session and using the Brag Book taught me to pause and recognise my own progress- instead of rushing from one achievement to the next.',
    },
    {
      name: 'Avantika Pandey',
      role: 'AI Content Strategist, Adobe',
      quote: 'Created with so much thought, intention, and heart. If you’re looking for a way to celebrate your achievements and truly own your story, this is it.',
    },
  ];

  const carousel = document.querySelector('.testimonials');
  const viewport = carousel.querySelector('.testimonials__slides');
  const counter = carousel.querySelector('.testimonials__counter');
  const [previous, next] = carousel.querySelectorAll('button');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const slides = testimonials.map(({ name, role, quote }, index) => {
    const slide = document.createElement('figure');
    slide.className = 'testimonials__slide';
    slide.setAttribute('role', 'group');
    slide.setAttribute('aria-roledescription', 'slide');
    slide.setAttribute('aria-label', `${index + 1} of ${testimonials.length}`);

    const blockquote = document.createElement('blockquote');
    blockquote.textContent = `“${quote}”`;
    const caption = document.createElement('figcaption');
    const authorName = document.createElement('span');
    const authorRole = document.createElement('span');
    authorName.className = 'testimonials__author';
    authorRole.className = 'testimonials__role';
    authorName.textContent = `- ${name}`;
    authorRole.textContent = role;
    const separator = document.createElement('span');
    separator.className = 'testimonials__author-separator';
    separator.setAttribute('aria-hidden', 'true');
    separator.textContent = ' · ';
    caption.append(authorName, separator, authorRole);
    slide.append(blockquote, caption);
    viewport.append(slide);
    return slide;
  });

  const pad = (number) => String(number).padStart(2, '0');
  let index = 0;
  let hovering = window.matchMedia('(hover: hover)').matches && carousel.matches(':hover');
  let stopped = false;
  let timer;
  let animation;
  let swipe;

  function render(manual) {
    slides.forEach((slide, position) => {
      const inactive = position !== index;
      slide.inert = inactive;
      slide.setAttribute('aria-hidden', String(inactive));
    });
    counter.setAttribute('aria-live', manual ? 'polite' : 'off');
    counter.textContent = `${pad(index + 1)} / ${pad(slides.length)}`;
  }

  function scheduleRotation() {
    window.clearTimeout(timer);
    if (stopped || hovering || swipe || carousel.matches(':focus-within') || document.hidden || reducedMotion.matches) return;
    timer = window.setTimeout(() => move(1, false), 7000);
  }

  function move(direction, manual = true) {
    animation?.cancel();
    index = (index + direction + slides.length) % slides.length;
    render(manual);
    if (!reducedMotion.matches) {
      animation = slides[index].animate([
        { opacity: 0, transform: `translateX(${direction * 12}px)` },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 350, easing: 'ease-out' });
    }
    scheduleRotation();
  }

  previous.addEventListener('click', () => {
    stopped = true;
    move(-1);
  });
  next.addEventListener('click', () => {
    stopped = true;
    move(1);
  });
  carousel.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowLeft' ? -1 : 1);
  });

  carousel.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    scheduleRotation();
  });
  carousel.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
    scheduleRotation();
  });
  carousel.addEventListener('focusin', scheduleRotation);
  carousel.addEventListener('focusout', () => window.setTimeout(scheduleRotation, 0));
  document.addEventListener('visibilitychange', scheduleRotation);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) animation?.cancel();
    scheduleRotation();
  });

  // Keep vertical page scrolling native and handle clearly horizontal gestures.
  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    viewport.setPointerCapture(event.pointerId);
    scheduleRotation();
  });
  viewport.addEventListener('pointerup', (event) => {
    if (event.pointerId !== swipe?.id) return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) {
      move(dx < 0 ? 1 : -1);
    } else {
      scheduleRotation();
    }
  });
  viewport.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId !== swipe?.id) return;
    swipe = undefined;
    scheduleRotation();
  });

  render(false);
  scheduleRotation();
})();
