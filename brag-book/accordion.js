(() => {
  const includesCards = [
    { icon: 'book-open', title: 'Brag Book', description: '170-page A5 hardbound, lay-flat gold binding' },
    { icon: 'mic', title: 'Live workshop', description: '2-hr Art of Bragging, 8-10 people' },
    { icon: 'message-circle', title: 'Brag Room access', description: 'WhatsApp community with regular prompts' },
    { icon: 'pen-line', title: '60+ guided prompts', description: 'Across 19 sections' },
    { icon: 'palette', title: '15+ illustrations', description: 'Hand-drawn throughout' },
    { icon: 'star', title: '20 cards', description: '8 appreciation + 12 affirmation' },
    { icon: 'sticker', title: '140+ stickers', description: 'Make it your own' },
    { icon: 'bookmark', title: 'Affirmation bookmark', description: 'Keeps your place' },
  ];

  const includesIcons = {
    'book-open': '<path d="M12 7v14M3 18V4h4a5 5 0 0 1 5 5 5 5 0 0 1 5-5h4v14h-4a5 5 0 0 0-5 3 5 5 0 0 0-5-3Z"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6"/>',
    'message-circle': '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/>',
    'pen-line': '<path d="M12 20h9M16 4a2.8 2.8 0 0 1 4 4L9 19l-5 1 1-5Z"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a1.5 1.5 0 0 0 1-2.6 1.5 1.5 0 0 1 1-2.6H17a4 4 0 0 0 4-4c0-5-4-8.8-9-8.8Z"/><path d="M7.5 12h.01M10 7.5h.01M15 7.5h.01M18 11h.01"/>',
    star: '<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.2-5.6-2.9-5.6 2.9 1-6.2-4.5-4.4 6.3-.9Z"/>',
    sticker: '<path d="M16 22H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v8l-6 6Z"/><path d="M16 22v-4a2 2 0 0 1 2-2h4M8 9h.01M16 9h.01M8 14c1.8 2.2 4.9 2.2 6.7.5"/>',
    bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z"/>',
  };

  const sections = [
    { id: 'includes', title: 'This includes', type: 'dark-grid', items: includesCards },
    {
      id: 'benefits',
      title: 'Benefits',
      type: 'ul',
      items: [
        'Remember what you have achieved: Keep your wins, compliments, and challenges overcome in one place, so you don’t have to rely on memory.',
        'Give yourself credit: Guided prompts help you recognise the contribution behind things you dismiss as “nothing” or “just doing my work.”',
        'Find the words to explain your value: Practise turning your experiences into clear examples for appraisals, interviews, client pitches, and everyday conversations.',
        'Return to evidence on doubtful days: Revisit what you’ve handled, learned, and accomplished when you struggle to see your own progress.',
        'Get help starting: The live Art of Bragging workshop gives you time to reflect, write, and practise speaking in a small group.',
        'Keep adding to your story: Regular prompts from the Brag Room community help you notice and record achievements as they happen.',
      ],
    },
    {
      id: 'how-to-use',
      title: 'How to use your Brag Book',
      type: 'ol',
      items: [
        'Kick off at the live Art of Bragging workshop: Join our live session, complimentary with the book where we help you spot your overlooked wins, articulate them and share on the call for real-time feedback.',
        'Record your achievements: Add small and big wins, challenges you’ve handled, compliments, and feedback. Include what you did and the difference it made.',
        'Check your self-doubt against evidence: Write down what you’re doubting, then revisit specific experiences that support or challenge that belief.',
        'Prepare for important conversations: Use your entries to draft answers for interviews, organise achievements for appraisals, and develop examples for client pitches.',
        'Practise and keep updating: Bring an experience to the Art of Bragging workshop, use the community prompts, and keep adding to your journal.',
      ],
    },
    {
      id: 'technical-specs',
      title: 'Technical Specs',
      type: 'ol',
      items: [
        'Size: 21 cm x 14.8 cm (A5)- fits perfectly in your work bag.',
        'Cover: Premium hardbound glossy cover with gold-foiled lettering.',
        'Sliders: 120 GSM, 15+ illustrated colour pages.',
        'Paper: 120 GSM ultra-smooth, natural-shade, ink-friendly paper. 300 GSM card stock for affirmation & appreciation cards.',
        'Binding: Premium gold wire-bound for sturdy flat-lay easy writing.',
        'Pages: 170 pages.',
        'Bookmark: 1 attached affirmation bookmark.',
      ],
    },
    {
      id: 'shipping',
      title: 'Shipping timelines',
      type: 'p',
      items: ['The product ships in 2-3 days once the order is placed. Once shipped, it takes 7-10 days.'],
    },
  ];

  const accordion = document.querySelector('#product-accordion');
  function renderIncludesGrid(items) {
    const grid = document.createElement('div');
    grid.className = 'includes-dark';
    grid.setAttribute('role', 'list');
    for (const { icon, title, description } of items) {
      const card = document.createElement('div');
      card.className = 'includes-dark__card';
      card.setAttribute('role', 'listitem');
      card.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${includesIcons[icon]}</svg>`;
      const name = document.createElement('h3');
      name.textContent = title;
      const summary = document.createElement('p');
      summary.textContent = description;
      card.append(name, summary);
      grid.append(card);
    }
    return grid;
  }

  const rows = sections.map(({ id, title, type, items }) => {
    const row = document.createElement('div');
    row.className = 'product-accordion__row';
    const heading = document.createElement('h2');
    heading.className = 'product-accordion__heading';
    const button = document.createElement('button');
    button.className = 'product-accordion__trigger';
    button.type = 'button';
    button.id = `product-accordion-${id}-trigger`;
    button.textContent = title;
    button.insertAdjacentHTML('beforeend', '<svg class="product-accordion__chevron" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m4.5 7 4.5 4.5L13.5 7"/></svg>');

    const panel = document.createElement('div');
    panel.id = `product-accordion-${id}-panel`;
    panel.className = 'product-accordion__panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-labelledby', button.id);
    button.setAttribute('aria-controls', panel.id);
    const clip = document.createElement('div');
    clip.className = 'product-accordion__clip';
    const content = document.createElement('div');
    content.className = 'product-accordion__content';
    const copy = type === 'dark-grid' ? renderIncludesGrid(items) : document.createElement(type);

    if (type === 'p') {
      copy.textContent = items[0];
    } else if (type === 'ul' || type === 'ol') {
      for (const item of items) {
        const li = document.createElement('li');
        const text = Array.isArray(item) ? item.join('') : item;
        const separator = Array.isArray(item) ? item[0].length : text.indexOf(':');
        if (separator === -1) {
          li.textContent = text;
        } else {
          const label = document.createElement('strong');
          label.textContent = text.slice(0, separator);
          li.append(label, text.slice(separator));
        }
        copy.append(li);
      }
    }

    heading.append(button);
    content.append(copy);
    clip.append(content);
    panel.append(clip);
    row.append(heading, panel);

    const entry = { button, panel };
    setExpanded(entry, false);
    accordion.append(row);
    return entry;
  });

  let expanded = null;

  function setExpanded({ button, panel }, open) {
    button.setAttribute('aria-expanded', String(open));
    panel.inert = !open;
  }

  rows.forEach((row, index) => {
    row.button.addEventListener('click', () => {
      if (expanded) setExpanded(expanded, false);
      expanded = expanded === row ? null : row;
      if (expanded) setExpanded(expanded, true);
    });

    row.button.addEventListener('keydown', (event) => {
      const destinations = {
        ArrowUp: (index + rows.length - 1) % rows.length,
        ArrowDown: (index + 1) % rows.length,
        Home: 0,
        End: rows.length - 1,
      };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      rows[destinations[event.key]].button.focus();
    });
  });
})();
