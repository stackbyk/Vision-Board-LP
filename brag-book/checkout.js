(() => {
  const dialog = document.querySelector('.brag-checkout');
  const form = dialog.querySelector('.brag-checkout__form');
  const delivery = dialog.querySelector('.brag-checkout__delivery');
  const reference = dialog.querySelector('.brag-checkout__reference');
  const fields = form.querySelector('fieldset');
  const button = form.querySelector('button[type="submit"]');
  const close = dialog.querySelector('.brag-checkout__close');
  const message = dialog.querySelector('.brag-checkout__message');
  const heading = dialog.querySelector('h2');
  const summary = dialog.querySelector('.brag-checkout__summary');
  const successNote = dialog.querySelector('.brag-checkout__success-note');
  const states = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa',
    'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
    'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland',
    'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
    'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands',
    'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
    'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
  ];
  for (const state of states) form.elements.state.add(new Option(state, state));

  let busy = false;
  let quantity = 1;
  let summaryUnitPrice = productPricing.price;
  let opener;
  let pendingPayment = null;
  let confirmedOrder = null;
  const sentEvents = new Set();
  const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);

  function track(event, count, value, eventId) {
    const key = event + ':' + eventId;
    try {
      if (typeof window.fbq !== 'function' || sentEvents.has(key)) return;
      const storageKey = 'bb_meta_purchase:' + eventId;
      if (event === 'Purchase') {
        try { if (localStorage.getItem(storageKey)) return; } catch {}
      }
      window.fbq('track', event, {
        content_name: 'The Brag Book Journal', content_ids: ['brag-book'],
        content_type: 'product', quantity: count, num_items: count, value, currency: 'INR',
        contents: [{ id: 'brag-book', quantity: count }],
      }, { eventID: eventId });
      sentEvents.add(key);
      if (event === 'Purchase') {
        try { localStorage.setItem(storageKey, '1'); } catch {}
      }
    } catch { /* Analytics must never interrupt checkout. */ }
  }

  function attribution() {
    try {
      const url = new URL(location.href);
      const cookie = name => {
        const entry = document.cookie.split(';').find(part => part.trim().startsWith(name + '='));
        return entry ? decodeURIComponent(entry.trim().slice(name.length + 1)) : null;
      };
      const fbclid = url.searchParams.get('fbclid');
      return {
        fbp: cookie('_fbp'), fbc: cookie('_fbc') || (fbclid ? 'fb.1.' + Date.now() + '.' + fbclid : null),
        event_source_url: url.href,
        ...Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].map(key => [key, url.searchParams.get(key)])),
      };
    } catch { return { event_source_url: location.href }; }
  }

  function active(value) {
    document.dispatchEvent(new CustomEvent('lmd:checkout-state', { detail: { active: value } }));
  }

  function updateSummaryQuantity() {
    const output = summary.querySelector('output');
    if (!output) return;
    output.value = quantity;
    summary.querySelector('[data-quantity-change="-1"]').disabled = busy || Boolean(pendingPayment) || quantity === 1;
    summary.querySelector('[data-quantity-change="1"]').disabled = busy || Boolean(pendingPayment) || quantity === maxPurchaseQuantity;
    summary.querySelector('[data-order-total]').textContent = 'Total: ' + money(quantity * summaryUnitPrice);
  }

  function renderSummary(count, total, orderId) {
    summaryUnitPrice = total / count;
    const product = document.createElement('div');
    product.className = 'brag-checkout__product';
    const title = document.createElement('p');
    title.textContent = 'The Brag Book Journal';
    const unit = document.createElement('p');
    unit.className = 'brag-checkout__unit';
    unit.textContent = money(total / count) + ' each';
    product.append(title, unit);
    const row = document.createElement('div');
    row.className = 'brag-checkout__quantity';
    if (orderId) {
      row.textContent = 'Qty: ' + count;
    } else {
      const stepper = document.createElement('div');
      stepper.className = 'product-purchase__stepper';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.dataset.quantityChange = '-1';
      minus.setAttribute('aria-label', 'Decrease quantity');
      minus.textContent = '−';
      const output = document.createElement('output');
      output.setAttribute('aria-label', 'Quantity');
      output.setAttribute('aria-live', 'polite');
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.dataset.quantityChange = '1';
      plus.setAttribute('aria-label', 'Increase quantity');
      plus.textContent = '+';
      stepper.append(minus, output, plus);
      row.append(stepper);
    }
    const totalLine = document.createElement('p');
    totalLine.dataset.orderTotal = '';
    totalLine.textContent = 'Total: ' + money(total);
    summary.replaceChildren(product, row, totalLine);
    if (orderId) {
      reference.textContent = 'Order reference: ' + orderId;
      reference.hidden = false;
    } else {
      updateSummaryQuantity();
    }
  }

  summary.addEventListener('click', event => {
    const control = event.target.closest('[data-quantity-change]');
    if (!control || control.disabled || busy || pendingPayment || confirmedOrder) return;
    window.lmdCart.updateQty('the-brag-book-journal', quantity + Number(control.dataset.quantityChange));
  });
  document.addEventListener('lmd:cart-updated', ({ detail }) => {
    if (!dialog.open || busy || pendingPayment || confirmedOrder) return;
    if (detail.quantity < 1) { dialog.close(); return; }
    quantity = detail.quantity;
    updateSummaryQuantity();
  });

  function setBusy(value) {
    busy = value;
    updateSummaryQuantity();
    fields.disabled = value || Boolean(pendingPayment);
    button.disabled = value;
    close.disabled = value;
    button.setAttribute('aria-busy', String(value));
    button.textContent = value ? (pendingPayment ? 'Verifying payment...' : 'Opening secure payment...') :
      (pendingPayment ? 'Retry payment verification' : 'Proceed to Pay');
  }

  function restore(text) {
    setBusy(false);
    if (!dialog.open) dialog.showModal();
    active(true);
    message.textContent = text;
    message.tabIndex = -1;
    message.focus();
  }

  function openCheckout() {
    if (busy || dialog.open) return;
    opener = document.activeElement;
    window.lmdCart.closeCart(false);
    if (!pendingPayment) {
      quantity = window.lmdCart.getCount();
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxPurchaseQuantity) return;
      confirmedOrder = null;
      delivery.hidden = true;
      reference.hidden = true;
      heading.textContent = 'Checkout';
      form.hidden = false;
      successNote.hidden = true;
      message.textContent = '';
      renderSummary(quantity, productPricing.price * quantity);
    }
    setBusy(false);
    dialog.showModal();
    active(true);
    (pendingPayment ? button : form.elements.name).focus();
    track('InitiateCheckout', quantity, productPricing.price * quantity, crypto.randomUUID());
  }

  function validate() {
    const data = Object.fromEntries(new FormData(form));
    for (const name of Object.keys(data)) data[name] = data[name].trim();
    const errors = {
      name: data.name.length >= 2 && data.name.length <= 100 ? '' : 'Enter your full name.',
      email: data.email.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) ? '' : 'Enter a valid email.',
      phone: /^[6-9][0-9]{9}$/.test(data.phone) ? '' : 'Enter a valid 10-digit Indian mobile number.',
      pincode: /^[1-9][0-9]{5}$/.test(data.pincode) ? '' : 'Enter a valid 6-digit pincode.',
      line1: data.line1 ? '' : 'Enter your street address.',
      line2: '',
      city: data.city ? '' : 'Enter your city.',
      state: states.includes(data.state) ? '' : 'Choose your state or Union territory.',
    };
    let first;
    for (const [name, error] of Object.entries(errors)) {
      form.elements[name].setAttribute('aria-invalid', String(Boolean(error)));
      document.querySelector('#bb-error-' + name).textContent = error;
      if (error && !first) first = form.elements[name];
    }
    if (first) { first.focus(); return null; }
    return data;
  }

  async function post(path, data) {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data), signal: AbortSignal.timeout(20000),
    });
    return { response, body: await response.json() };
  }

  async function verifyPayment() {
    const pending = pendingPayment;
    if (!pending) return;
    try {
      const result = await post('/api/verify-payment', {
        productId: 'brag-book', orderRecordId: pending.order.orderRecordId,
        razorpay_order_id: pending.payment.razorpay_order_id,
        razorpay_payment_id: pending.payment.razorpay_payment_id,
        razorpay_signature: pending.payment.razorpay_signature,
      });
      if (!result.response.ok || result.body.verified !== true || result.body.saved !== true) {
        throw new Error('Verification pending');
      }
      track('Purchase', pending.order.quantity, pending.order.amount / 100, pending.order.eventId);
      window.lmdCart.clearCart();
      confirmedOrder = { id: pending.order.orderRecordId, paymentId: pending.payment.razorpay_payment_id };
      pendingPayment = null;
      setBusy(false);
      form.hidden = true;
      heading.textContent = 'Order confirmed';
      renderSummary(pending.order.quantity, pending.order.amount / 100, pending.order.orderRecordId);
      successNote.hidden = false;
      const address = pending.shippingAddress;
      delivery.querySelector('p').textContent = [address.line1, address.line2, address.city, address.state, address.pincode].filter(Boolean).join(', ');
      delivery.hidden = false;
      message.textContent = '';
      if (!dialog.open) dialog.showModal();
      active(true);
      heading.focus();
    } catch {
      restore('We could not confirm your payment yet. Retry verification below. Please do not pay again. Payment reference: ' + pending.payment.razorpay_payment_id);
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    if (pendingPayment) {
      setBusy(true);
      await verifyPayment();
      return;
    }
    const customer = validate();
    if (!customer) return;
    setBusy(true);
    message.textContent = '';
    try {
      if (typeof window.Razorpay !== 'function') throw new Error('Checkout unavailable');
      let eventId = crypto.randomUUID();
      const payload = {
        productId: 'brag-book', quantity, eventId,
        name: customer.name, email: customer.email, phone: customer.phone,
        shippingAddress: { line1: customer.line1, line2: customer.line2, city: customer.city, state: customer.state, pincode: customer.pincode },
        ...attribution(),
      };
      let created = await post('/api/create-order', payload);
      if (created.response.status === 409) {
        eventId = crypto.randomUUID();
        created = await post('/api/create-order', { ...payload, eventId });
      }
      const order = created.body;
      if (!created.response.ok || !order.orderId || !order.orderRecordId || !order.keyId ||
          order.eventId !== eventId || order.currency !== 'INR' || order.productId !== 'brag-book' ||
          order.quantity !== quantity || !Number.isSafeInteger(order.amount) || order.amount <= 0) {
        throw new Error('Order creation failed');
      }
      renderSummary(order.quantity, order.amount / 100);
      let successStarted = false;
      let dismissed = false;
      let failureMessage = 'Payment was cancelled. Your details are saved here so you can try again.';
      const checkout = new window.Razorpay({
        key: order.keyId, order_id: order.orderId, amount: order.amount, currency: order.currency,
        name: 'Livin’ My Dream', description: 'The Brag Book Journal',
        prefill: { name: customer.name, email: customer.email, contact: '+91' + customer.phone },
        notes: { productId: 'brag-book', order_record_id: order.orderRecordId, event_id: order.eventId },
        theme: { color: '#472C7D' },
        handler: async payment => {
          if (successStarted || dismissed) return;
          successStarted = true;
          pendingPayment = { order, payment, shippingAddress: payload.shippingAddress };
          await verifyPayment();
        },
        modal: {
          ondismiss: () => {
            if (successStarted || dismissed) return;
            dismissed = true;
            restore(failureMessage);
          },
        },
      });
      checkout.on('payment.failed', () => {
        if (successStarted || dismissed) return;
        failureMessage = 'Payment did not complete. Please try again; your details are still filled in.';
        checkout.close();
        if (!dismissed) {
          dismissed = true;
          restore(failureMessage);
        }
      });
      dialog.close();
      checkout.open();
    } catch {
      restore('Could not open secure payment. Please check your connection and try again.');
    }
  });

  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (busy) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    if (busy) return; // Razorpay is now active.
    active(false);
    const trigger = opener?.closest('[inert]') ? document.querySelector('.product-purchase__cta') : opener;
    trigger?.focus({ preventScroll: true });
  });
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button:enabled, input:enabled, select:enabled')]
      .filter(element => !element.closest('[hidden]'));
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  document.addEventListener('lmd:checkout', openCheckout);
  document.addEventListener('lmd:cart-added', ({ detail }) => {
    track('AddToCart', detail.quantity, productPricing.price * detail.quantity, crypto.randomUUID());
  });
  track('ViewContent', 1, productPricing.price, crypto.randomUUID());
})();
