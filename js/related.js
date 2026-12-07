(() => {
  const section = document.querySelector('#related-products');
  const current = find(document.querySelector('#product-add')?.dataset.add);
  if (!section || !current) return;

  // The catalog has two labels for compressors. Keep the rest of the types distinct.
  function family(product) {
    const category = product[2];
    if (category === 'bundle') return category;
    return product[6] === 'КОМПРЕССИЯ' ? 'КОМПРЕССОР' : product[6];
  }

  const type = family(current);
  const bundleTypes = (item) => new Set((item[10] || []).map(find).filter(Boolean).map(family));
  const types = type === 'bundle' ? bundleTypes(current) : null;
  const candidates = PRODUCTS.filter((item) =>
    item !== current &&
    item[2] === current[2] &&
    family(item) === type &&
    (!types || [...bundleTypes(item)].some((effect) => types.has(effect))),
  );
  if (!candidates.length) return;

  const price = current[3];
  candidates.sort((a, b) => Math.abs(a[3] - price) - Math.abs(b[3] - price) || a[3] - b[3]);
  const cheaper = candidates.find((item) => item[3] < price);
  const dearer = candidates.find((item) => item[3] > price);
  const similar = [...new Set([cheaper, dearer, ...candidates].filter(Boolean))]
    .slice(0, 3)
    .sort((a, b) => a[3] - b[3]);

  const descriptions = {
    СИНТЕЗАТОР: 'Другие синтезаторы с близкими ценами.',
    bundle: 'Другие наборы с эффектами того же типа.',
    КОМПРЕССОР: 'Компрессоры и наборы компрессоров для управления динамикой.',
    ДИЛЕЙ: 'Другие плагины для создания эха и повторов.',
    РЕВЕРБЕРАЦИЯ: 'Другие плагины для создания пространства.',
  };
  document.querySelector('#related-description').textContent =
    descriptions[type] || 'Другие товары того же типа.';

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function card(item) {
    const [title, , , cost, , , kind, , brand, image, items] = item;
    const id = slug(title);
    const article = element('article', '', 'related-card');
    const link = element('a', '', 'related-card__link');
    link.href = 'product.html?id=' + encodeURIComponent(id);
    const frame = element('div', '', 'related-card__image');
    const imageItems = image ? [item] : (items || []).slice(0, 2).map(find).filter(Boolean);
    frame.classList.toggle('related-card__image--bundle', imageItems.length > 1);
    for (const product of imageItems) {
      const img = element('img');
      img.src = 'images/' + encodeURIComponent(product[9]);
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      frame.append(img);
    }
    const body = element('div', '', 'related-card__body');
    body.append(
      element('p', [brand, kind].filter(Boolean).join(' · '), 'related-card__meta'),
      element('h3', title),
      element('strong', itemPrice(item)),
    );
    const difference = Math.abs(cost - price);
    body.append(element('p',
      difference ? 'На ' + formatPrice(difference) + (cost < price ? ' дешевле' : ' дороже') : 'Та же цена',
      'related-card__difference'));
    link.append(frame, body);
    article.append(link);
    return article;
  }

  document.querySelector('#related-grid').replaceChildren(...similar.map(card));
  section.hidden = false;
})();
