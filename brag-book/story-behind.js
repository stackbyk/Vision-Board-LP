(() => {
  const parts = document.querySelectorAll('.story-behind [data-story-reveal]');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('story-behind__revealed');
      observer.unobserve(target);
    }
  });

  parts.forEach((part) => observer.observe(part));
})();
