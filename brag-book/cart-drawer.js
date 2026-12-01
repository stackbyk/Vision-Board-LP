(() => {
  const drawer = document.querySelector('.cart-drawer');
  const find = (name) => drawer.querySelector(`.cart-drawer__${name}`);
  const closeButton = find('close');
  const continueButton = find('continue');
  const checkoutButton = find('checkout');
  const discountToggle = find('discount-toggle');
  const discountFields = find('discount-fields');
  const list = find('items');
  const empty = find('empty');
  const countBadge = find('count');
  const total = find('total').querySelector('strong');
  const savings = find('savings');
  const limitNotice = find('limit');
  const status = find('status');
  const template = document.querySelector('#cart-item-template');
  const purchaseButton = document.querySelector('.product-purchase__cta');
  const storageKey = 'lmd-cart-v1';
  const maxQuantity = maxPurchaseQuantity;
  const formatter = new Intl.NumberFormat('en-IN');
  const formatPrice = (value) => `₹${formatter.format(value)}`;
  const product = {
    id: 'the-brag-book-journal',
    title: 'The Brag Book Journal',
    image: galleryItems.find(({ type }) => type === 'image').src,
    ...productPricing,
  };

  const cart = { items: [] };
  let opener;
  let announcementFrame;

  // Restore only the versioned cart and repair stale price or quantity data.
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    const item = Array.isArray(saved?.items) && saved.items.find((entry) => entry?.id === product.id);
    if (item) {
      const valid = item.price === product.price &&
        Number.isInteger(item.quantity) && item.quantity >= 1 && item.quantity <= maxQuantity;
      cart.items.push({ ...product, quantity: valid ? item.quantity : 1 });
      if (!valid) saveCart();
    }
  } catch {
    // Storage may be disabled or contain invalid data.
  }

  function getCount() {
    return cart.items.reduce((count, item) => count + item.quantity, 0);
  }

  function getTotal() {
    return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }

  function announceCart() {
    const count = getCount();
    status.textContent = '';
    cancelAnimationFrame(announcementFrame);
    announcementFrame = requestAnimationFrame(() => {
      status.textContent = `Cart updated, ${count} ${count === 1 ? 'item' : 'items'}`;
    });
  }

  function render() {
    const focusedButton = list.contains(document.activeElement) ? document.activeElement : null;
    const rows = cart.items.map((item) => {
      const row = template.content.firstElementChild.cloneNode(true);
      row.dataset.id = item.id;
      row.querySelector('.cart-item__image').src = item.image;
      row.querySelector('.cart-item__image').alt = item.title;
      row.querySelector('.cart-item__title').textContent = item.title;
      row.querySelector('.cart-item__prices strong').textContent = formatPrice(item.price);
      row.querySelector('.cart-item__prices s').textContent = formatPrice(item.comparePrice);
      row.querySelector('.cart-item__prices span').textContent = `Save ${formatPrice(item.comparePrice - item.price)}`;
      row.querySelector('.cart-item__total').textContent = formatPrice(item.price * item.quantity);
      row.querySelector('output').value = item.quantity;
      row.querySelector('[data-action="decrease"]').disabled = item.quantity === 1;
      row.querySelector('[data-action="increase"]').disabled = item.quantity === maxQuantity;
      return row;
    });

    list.replaceChildren(...rows);
    const count = getCount();
    countBadge.textContent = count;
    total.textContent = formatPrice(getTotal());
    const saved = cart.items.reduce((sum, item) => sum + (item.comparePrice - item.price) * item.quantity, 0);
    savings.hidden = saved <= 0;
    savings.textContent = saved > 0 ? `You save ${formatPrice(saved)}` : '';
    limitNotice.hidden = !cart.items.some((item) => item.quantity === maxQuantity);
    empty.hidden = count > 0;
    checkoutButton.disabled = count === 0;

    if (focusedButton) {
      const row = rows.find(({ dataset }) => dataset.id === focusedButton.closest('.cart-item').dataset.id);
      const replacement = row?.querySelector(`[data-action="${focusedButton.dataset.action}"]:enabled`);
      (replacement ?? row?.querySelector('button:enabled') ?? continueButton).focus();
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cart));
    } catch {
      // Keep the in-memory cart usable when storage is unavailable.
    }
  }

  function commit() {
    saveCart();
    render();
    if (drawer.open) announceCart();
    document.dispatchEvent(new CustomEvent('lmd:cart-updated', { detail: { quantity: getCount() } }));
  }

  function addItem(id, requestedQuantity) {
    const quantity = Number(requestedQuantity);
    if (id !== product.id || !Number.isInteger(quantity) || quantity < 1) return false;
    const previousCount = getCount();
    const existing = cart.items.find((item) => item.id === id);
    if (existing) {
      existing.quantity = Math.min(maxQuantity, existing.quantity + quantity);
    } else {
      cart.items.push({ ...product, quantity: Math.min(maxQuantity, quantity) });
    }
    commit();
    const added = getCount() - previousCount;
    if (added > 0) document.dispatchEvent(new CustomEvent('lmd:cart-added', { detail: { quantity: added } }));
    return true;
  }

  function updateQty(id, quantity) {
    const item = cart.items.find((entry) => entry.id === id);
    if (!item || !Number.isInteger(quantity)) return;
    const previous = item.quantity;
    item.quantity = Math.max(1, Math.min(maxQuantity, quantity));
    commit();
    if (item.quantity > previous) document.dispatchEvent(new CustomEvent('lmd:cart-added', { detail: { quantity: item.quantity - previous } }));
  }

  function removeItem(id) {
    cart.items = cart.items.filter((item) => item.id !== id);
    commit();
  }

  function openCart(trigger = document.activeElement) {
    if (drawer.open) return;
    opener = trigger;
    status.textContent = '';
    drawer.showModal();
    closeButton.focus();
    announceCart();
  }

  function closeCart(restoreFocus = true) {
    if (!drawer.open) return;
    drawer.close();
    cancelAnimationFrame(announcementFrame);
    if (!restoreFocus) return;
    const trigger = opener;
    if (trigger?.matches('[data-cart-trigger]')) {
      // Let the quick purchase bar update its visibility before restoring focus.
      queueMicrotask(() => {
        if (drawer.open) return;
        (trigger.closest('[inert]') ? purchaseButton : trigger).focus({ preventScroll: true });
      });
    } else {
      trigger?.focus({ preventScroll: true });
    }
  }

  document.addEventListener('lmd:add-to-cart', ({ detail }) => {
    if (detail?.productId !== product.id) return;
    if (addItem(detail.productId, detail.quantity)) {
      document.dispatchEvent(new CustomEvent('lmd:checkout'));
    }
  });

  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    const id = button.closest('.cart-item').dataset.id;
    const { action } = button.dataset;
    if (action === 'remove') {
      removeItem(id);
      return;
    }
    const item = cart.items.find((entry) => entry.id === id);
    updateQty(id, item.quantity + (action === 'increase' ? 1 : -1));
  });

  closeButton.addEventListener('click', closeCart);
  continueButton.addEventListener('click', closeCart);
  drawer.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeCart();
  });
  drawer.addEventListener('click', (event) => {
    if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) closeCart();
  });
  drawer.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = [...drawer.querySelectorAll('button:enabled, input:enabled')]
      .filter((element) => !element.closest('[hidden]'));
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  discountToggle.addEventListener('click', () => {
    const expanded = discountFields.hidden;
    discountFields.hidden = !expanded;
    discountToggle.setAttribute('aria-expanded', expanded);
    discountToggle.querySelector('span').textContent = expanded ? '−' : '+';
  });

  checkoutButton.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('lmd:checkout', {
      detail: { items: cart.items.map((item) => ({ ...item })) },
    }));
  });

  function clearCart() {
    cart.items = [];
    commit();
  }
  window.lmdCart = { addItem, updateQty, removeItem, getCount, getTotal, openCart, closeCart, clearCart };
  render();
})();
