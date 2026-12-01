(() => {
  const section = document.querySelector('.faq');
  const cards = [...section.querySelectorAll('.faq__card')];
  const buttons = cards.map((card) => card.querySelector('.faq__trigger'));
  const panels = cards.map((card) => card.querySelector('.faq__panel'));

  // Static HTML keeps the questions readable and supplies the same copy to the schema.
  const questions = cards.map((card) => ({
    q: card.querySelector('.faq__question').textContent,
    a: card.querySelector('.faq__answer').textContent,
  }));
  let openIndex = -1;

  function setOpen(index, open) {
    cards[index].classList.toggle('is-open', open);
    buttons[index].setAttribute('aria-expanded', String(open));
    panels[index].inert = !open;
  }

  buttons.forEach((button, index) => {
    button.querySelector('.faq__number').textContent = `${index + 1}. `;
    button.addEventListener('click', () => {
      const nextIndex = openIndex === index ? -1 : index;
      if (openIndex !== -1) setOpen(openIndex, false);
      if (nextIndex !== -1) setOpen(nextIndex, true);
      openIndex = nextIndex;
    });

    button.addEventListener('keydown', (event) => {
      const destinations = {
        ArrowUp: (index + buttons.length - 1) % buttons.length,
        ArrowDown: (index + 1) % buttons.length,
        Home: 0,
        End: buttons.length - 1,
      };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      buttons[destinations[event.key]].focus();
    });
  });

  const schema = document.createElement('script');
  schema.type = 'application/ld+json';
  schema.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(({ q, a }) => ({
      '@type': 'Question',
      name: q,
      acceptedAnswer: { '@type': 'Answer', text: a },
    })),
  });
  document.head.append(schema);
})();
