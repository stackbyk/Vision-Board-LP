const mainImage = document.querySelector('.product-gallery__image');
const mainVideo = document.querySelector('.product-gallery__video');
const thumbnails = document.querySelector('.product-gallery__thumbnails');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const guidedPrompts = 'assets/images/guided-prompts.png';

// Reorder or replace entries here to update both the stage and thumbnails.
const galleryItems = [
  { type: 'image', src: 'assets/images/What-is-Brag-Book.jpeg', alt: 'The Brag Book Journal, a purple spiral-bound journal' },
  { type: 'image', src: 'assets/images/WhatsApp-Image-2026-05-22-at-12.57.33-PM.jpeg', alt: 'A woman writing in the open Brag Book Journal' },
  { type: 'image', src: 'assets/images/mockup-shoot.png', alt: 'The hardbound Brag Book Journal in a styled product photo' },
  { type: 'image', src: 'assets/images/small-wins.png', alt: 'The Small Wins tracker inside the Brag Book Journal' },
  { type: 'image', src: 'assets/images/career-timeline.png', alt: 'The Career Timeline exercise inside the Brag Book Journal' },
  { type: 'image', src: 'assets/images/compliment-jar-slider.png', alt: 'The Compliment Jar page inside the Brag Book Journal' },
  { type: 'image', src: 'assets/images/sticker-page.png', alt: 'The Brag Book Journal sheet of motivational stickers' },
  { type: 'image', src: guidedPrompts, alt: 'Inside the Brag Book: beautifully illustrated sliders, guided prompts and thoughtfully designed activity pages' },
  { type: 'video', src: 'assets/video/Website_video.mp4', poster: guidedPrompts, alt: 'Brag Book Journal flip-through' },
];

let activeIndex;
let fade;

const buttons = galleryItems.map(({ type, src, poster, alt }, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'product-gallery__thumbnail';
  button.setAttribute('aria-label', type === 'video' ? 'View video' : `View image ${index + 1}`);

  const image = document.createElement('img');
  image.loading = 'lazy';
  image.alt = alt;
  image.src = poster ?? src;
  button.append(image);
  if (type === 'video') {
    button.insertAdjacentHTML('beforeend', '<svg class="product-gallery__play" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="10"/><path d="M8 5.5 14 10 8 14.5Z"/></svg>');
  }
  button.addEventListener('click', () => showImage(index));
  thumbnails.append(button);
  return button;
});

async function showImage(index, animate = true) {
  if (index === activeIndex) return;

  buttons[activeIndex]?.removeAttribute('aria-current');
  buttons[index].setAttribute('aria-current', 'true');
  activeIndex = index;

  const item = galleryItems[index];
  const isVideo = item.type === 'video';
  const media = isVideo ? mainVideo : mainImage;
  fade?.cancel();
  if (!mainVideo.hidden && !isVideo) mainVideo.pause();
  mainImage.hidden = isVideo;
  mainVideo.hidden = !isVideo;

  if (isVideo) {
    mainVideo.poster = item.poster;
    mainVideo.setAttribute('aria-label', item.alt);
  } else {
    mainImage.alt = item.alt;
  }
  if (media.getAttribute('src') !== item.src) media.src = item.src;

  if (!animate || reducedMotion.matches) return;
  if (!isVideo) {
    try {
      await mainImage.decode();
    } catch {
      // A newer selection can replace the image before it decodes.
      return;
    }
  }
  if (activeIndex === index && !reducedMotion.matches) {
    fade = media.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
  }
}

thumbnails.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

  const focusedIndex = buttons.indexOf(event.target);
  if (focusedIndex < 0) return;

  event.preventDefault();
  const offset = event.key === 'ArrowLeft' ? -1 : 1;
  const nextIndex = (focusedIndex + offset + buttons.length) % buttons.length;
  showImage(nextIndex);
  buttons[nextIndex].focus({ preventScroll: true });
  buttons[nextIndex].scrollIntoView({ block: 'nearest', inline: 'nearest' });
});

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) fade?.cancel();
});

showImage(0, false);

const purchase = document.querySelector('.product-purchase');
const productPricing = { price: 1499, comparePrice: 1899 };
const productPriceFormatter = new Intl.NumberFormat('en-IN');
const formatProductPrice = (price) => `₹${productPriceFormatter.format(price)}`;

purchase.querySelector('.product-purchase__current').textContent = formatProductPrice(productPricing.price);
purchase.querySelector('.product-purchase__original').textContent = formatProductPrice(productPricing.comparePrice);
purchase.querySelector('.product-purchase__saving').textContent = `Save ${formatProductPrice(productPricing.comparePrice - productPricing.price)}`;

const [decrease, increase] = purchase.querySelectorAll('.product-purchase__stepper button');
const quantityOutput = purchase.querySelector('output');
const cartButton = purchase.querySelector('.product-purchase__cta');
const maxPurchaseQuantity = 10;
const purchaseTriggers = [];
let purchaseLocked = false;

function readPurchaseQuantity() {
  const quantity = Number.parseInt(quantityOutput.value, 10) || 1;
  return Math.max(1, Math.min(maxPurchaseQuantity, quantity));
}

function setPurchaseQuantity(value) {
  const quantity = Math.max(1, Math.min(maxPurchaseQuantity, value));
  quantityOutput.value = quantity;
  decrease.disabled = quantity === 1;
  increase.disabled = quantity === maxPurchaseQuantity;
}

decrease.addEventListener('click', () => setPurchaseQuantity(readPurchaseQuantity() - 1));
increase.addEventListener('click', () => setPurchaseQuantity(readPurchaseQuantity() + 1));

function setPurchaseConfirmation(active) {
  for (const { button, label, confirmation } of purchaseTriggers) {
    button.disabled = active;
    label.hidden = active;
    confirmation.hidden = !active;
  }
}

function registerPurchaseTrigger(button, label, confirmation) {
  purchaseTriggers.push({ button, label, confirmation });
  button.addEventListener('click', () => {
    if (purchaseLocked) return;
    purchaseLocked = true;

    const quantity = readPurchaseQuantity();
    button.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('lmd:add-to-cart', {
      detail: { productId: 'the-brag-book-journal', quantity, price: productPricing.price },
    }));
    setPurchaseQuantity(1);
    setPurchaseConfirmation(true);

    window.setTimeout(() => {
      purchaseLocked = false;
      setPurchaseConfirmation(false);
      // The drawer may close before its purchase button is enabled again.
      if (document.activeElement === document.body) {
        (button.closest('[inert]') ? cartButton : button).focus({ preventScroll: true });
      }
    }, 1500);
  });
}

registerPurchaseTrigger(
  cartButton,
  purchase.querySelector('.product-purchase__label'),
  purchase.querySelector('.product-purchase__confirmation'),
);
