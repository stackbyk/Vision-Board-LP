(() => {
  const bar = document.querySelector('.sticky-cta');
  const button = bar.querySelector('button');
  const purchaseRow = document.querySelector('.product-purchase__actions');
  const drawer = document.querySelector('.cart-drawer');
  let checkoutActive = false;
  const thumbnail = bar.querySelector('.sticky-cta__thumbnail');

  thumbnail.src = galleryItems.find(({ type }) => type === 'image').src;
  bar.querySelector('.sticky-cta__current').textContent = formatProductPrice(productPricing.price);
  bar.querySelector('.sticky-cta__original').textContent = formatProductPrice(productPricing.comparePrice);

  function setVisibility(pastPurchaseRow) {
    const visible = pastPurchaseRow && !drawer.open && !checkoutActive;
    if (bar.inert === !visible) return;
    bar.setAttribute('aria-hidden', String(!visible));
    bar.inert = !visible;
    button.tabIndex = visible ? 0 : -1;
  }

  function updateVisibility() {
    setVisibility(purchaseRow.getBoundingClientRect().bottom <= 0);
  }

  new IntersectionObserver(([entry]) => {
    setVisibility(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
  }).observe(purchaseRow);

  document.addEventListener('lmd:checkout-state', ({ detail }) => {
    checkoutActive = detail.active;
    updateVisibility();
  });
  // A scroll jump can move the row from below to above without intersecting.
  window.addEventListener('scroll', updateVisibility, { passive: true });
  new MutationObserver(updateVisibility).observe(drawer, { attributes: true, attributeFilter: ['open'] });

  registerPurchaseTrigger(
    button,
    bar.querySelector('.sticky-cta__label'),
    bar.querySelector('.sticky-cta__confirmation'),
  );
})();
