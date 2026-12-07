let favorites = new Set();

(() => {
  const endpoint = 'collections';
  const grid = document.querySelector('#favorites-grid');
  const sort = document.querySelector('#favorites-sort');
  const empty = document.querySelector('#favorites-empty');
  const favoriteStatus = document.querySelector('#favorites-status');
  const retry = document.querySelector('#favorites-retry');
  const productFavorite = document.querySelector('#product-favorite');
  const table = document.querySelector('#compare-table');
  const wrapper = document.querySelector('#compare-table-wrap');
  const limit = 3;
  const query = new URLSearchParams(location.search);
  const isShared = Boolean(table && query.has('compare'));
  const sharedIDs = isShared
    ? [...new Set((query.get('compare') || '').split(',').filter(find))].slice(0, limit)
    : [];
  const shareButton = document.querySelector('#compare-share');
  const shareFallback = document.querySelector('#compare-share-link');
  const cards = new Map(
    [...(grid?.children || [])].map((card) => [slug(card.dataset.name), card]),
  );
  let state;
  let busy = false;
  let revision = 0;

  if (productFavorite && document.querySelector('#product-add')?.dataset.add) {
    productFavorite.dataset.favorite = document.querySelector('#product-add').dataset.add;
    productFavorite.hidden = false;
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function readLegacyFavorites() {
    try {
      const ids = JSON.parse(localStorage.getItem('freq-favorites') || '[]');
      return Array.isArray(ids) ? [...new Set(ids.filter(find))] : [];
    } catch {
      return [];
    }
  }

  function renderFavorites() {
    document.querySelectorAll('[data-favorite]').forEach((button) => {
      const selected = favorites.has(button.dataset.favorite);
      button.setAttribute('aria-pressed', String(selected));
      if (button === productFavorite) {
        button.textContent = selected ? '♥ В избранном' : '♡ В избранное';
      }
    });

    if (!grid) return;
    const ids = [...favorites].reverse();
    if (sort.value !== 'recent') {
      const direction = sort.value === 'low' ? 1 : -1;
      ids.sort((a, b) => (find(a)[3] - find(b)[3]) * direction);
    }
    for (const [id, card] of cards) card.hidden = !favorites.has(id);
    // Keep the existing cards, links and button handlers when sorting.
    const visibleOrder = [...grid.children].filter((card) => !card.hidden);
    if (ids.some((id, index) => cards.get(id) !== visibleOrder[index])) {
      for (const id of ids) if (cards.has(id)) grid.append(cards.get(id));
    }
    sort.closest('label').hidden = ids.length === 0;
    empty.hidden = !state || ids.length > 0;
    if (state) favoriteStatus.textContent = 'Сохранено товаров: ' + ids.length;
  }

  // A shared link stays usable on the static site. It contains only public catalog IDs.
  function sharedComparison() {
    const products = sharedIDs.map((id) => {
      const item = find(id);
      return {
        id,
        title: item[0],
        description: item[1],
        category: item[2],
        price: item[3],
        type: item[6],
        brand: item[8],
        image: item[9],
      };
    });
    const spec = (label) => (item) =>
      PRODUCT_DETAILS[item.id]?.specs?.find(([key]) => key === label)?.[1];
    const fields = [
      ['Цена', (item) => formatPrice(item.price)],
      ['Производитель', (item) => item.brand],
      ['Тип', (item) => item.type],
      ['Назначение', (item) => item.description],
      ['Клавиатура', spec('Клавиатура')],
      ['Полифония', spec('Полифония')],
      ['Звуковой движок', spec('Звуковой движок')],
      ['Подключение', spec('Подключение')],
      ['Аппаратный прототип', (item) => PRODUCT_DETAILS[item.id]?.prototype],
    ];
    const rows = fields.flatMap(([label, value]) => {
      const values = products.map(value);
      if (!values.some(Boolean)) return [];
      return [{ label, values: values.map((entry) => entry || '—'), different: new Set(values.map((entry) => entry || '—')).size > 1 }];
    });
    return { comparison: sharedIDs, products, rows };
  }

  const sharedView = isShared ? sharedComparison() : null;

  let previousComparison = '';

  function renderComparison() {
    const view = sharedView || state;
    const selected = view?.comparison || [];
    document.querySelectorAll('[data-compare]').forEach((button) => {
      const active = selected.includes(button.dataset.compare);
      button.hidden = isShared;
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? '✓ В сравнении' : 'Сравнить';
    });
    if (!table) return;
    const size = selected.length;
    const differences = document.querySelector('#compare-differences');
    const onlyDifferent = size >= 2 && differences.checked;
    const rows = (view?.rows || []).filter((row) => !onlyDifferent || row.different);
    document.querySelector('#compare-jump').hidden = size === 0;
    document.querySelector('#compare-clear').hidden = isShared || size === 0;
    document.querySelector('#compare-personal').hidden = !isShared;
    shareButton.hidden = size < 2;
    if (previousComparison !== selected.join(',')) shareFallback.hidden = true;
    previousComparison = selected.join(',');
    document.querySelector('#compare-count').textContent = '(' + size + '/' + limit + ')';
    document.querySelector('#compare-status').textContent = 'В сравнении: ' + size;
    document.querySelector('#compare-differences-label').hidden = size < 2;
    document.querySelector('#compare-note').hidden = !(onlyDifferent && rows.length === 0);
    document.querySelector('#compare-hint').textContent = size
      ? (isShared ? 'Сравнение по ссылке. Ваш список сохранён отдельно.' : 'Выбрано ' + size + ' из ' + limit + '.') +
        ' На узком экране таблицу можно прокрутить вправо.'
      : isShared ? 'Не удалось найти товары из ссылки. Откройте своё сравнение или вернитесь к каталогу.'
      : 'Отметьте до трёх товаров в каталоге.';
    wrapper.hidden = size === 0;
    if (!size) {
      table.replaceChildren();
      return;
    }

    const header = element('thead');
    const heading = header.insertRow();
    const corner = element('th', 'Характеристика');
    corner.scope = 'col';
    heading.append(corner);
    const minimum = Math.min(...view.products.map((item) => item.price));
    const showPriceBadge = size > 1 && view.products.some((item) => item.price > minimum);
    for (const item of view.products) {
      const cell = element('th');
      cell.scope = 'col';
      const link = element('a', '', 'comparison-product');
      link.href = 'product.html?id=' + encodeURIComponent(item.id);
      const image = item.image || find(find(item.id)?.[10]?.[0])?.[9];
      if (image) {
        const img = element('img');
        img.src = 'images/' + encodeURIComponent(image);
        img.alt = '';
        img.loading = 'lazy';
        link.append(img);
      }
      link.append(element('span', item.title));
      cell.append(link);
      if (showPriceBadge && item.price === minimum) {
        cell.append(element('span', 'Самая низкая цена', 'comparison-price-badge'));
      }
      const remove = element('button', 'Убрать', 'text-link comparison-remove');
      remove.type = 'button';
      remove.dataset.compareRemove = item.id;
      remove.setAttribute('aria-label', 'Убрать из сравнения: ' + item.title);
      if (!isShared) cell.append(remove);
      heading.append(cell);
    }

    const body = element('tbody');
    for (const row of rows) {
      const line = body.insertRow();
      line.classList.toggle('comparison-row--different', row.different);
      const label = element('th', row.label);
      label.scope = 'row';
      line.append(label, ...row.values.map((value) => element('td', value)));
    }
    table.replaceChildren(element('caption', 'Характеристики выбранных товаров', 'sr-only'), header, body);
  }

  function apply(view) {
    state = view;
    favorites = new Set(view?.favorites);
    renderFavorites();
    renderComparison();
    document.dispatchEvent(new Event('freq:collections-change'));
  }

  async function load() {
    if (busy) return;
    busy = true;
    const current = revision;
    if (retry) retry.hidden = true;
    try {
      let view = await apiRequest(endpoint);
      if (current !== revision) return;
      const ids = readLegacyFavorites();
      if (ids.length) {
        view = await apiRequest(endpoint, { list: 'favorites', action: 'import', ids });
        if (current !== revision) return;
        try { localStorage.removeItem('freq-favorites'); } catch {}
      }
      apply(view);
    } catch (error) {
      if (current !== revision) return;
      if (favoriteStatus) favoriteStatus.textContent = error.message;
      if (retry) retry.hidden = false;
    } finally {
      if (current === revision) busy = false;
    }
  }

  async function update(payload, onSuccess) {
    if (busy) return;
    if (!state) {
      toast('Не удалось загрузить списки. Попробуйте ещё раз.', 'error');
      load();
      return;
    }
    busy = true;
    const current = revision;
    try {
      const view = await apiRequest(endpoint, payload);
      if (current !== revision) return;
      apply(view);
      onSuccess?.();
    } catch (error) {
      if (current === revision) toast(error.message, 'error');
    } finally {
      if (current === revision) busy = false;
    }
  }

  document.addEventListener('click', (event) => {
    const favorite = event.target.closest('[data-favorite]');
    const compare = event.target.closest('[data-compare], [data-compare-remove]');
    if (favorite) {
      const id = favorite.dataset.favorite;
      const remove = favorites.has(id);
      update({ list: 'favorites', action: remove ? 'remove' : 'add', id }, () => {
        if (!remove) animateFeedback(favorite.querySelector('svg') || favorite);
        else if (grid) (grid.querySelector('article:not([hidden]) .favorite-button') || empty.querySelector('a')).focus();
        toast(remove ? 'Товар удалён из избранного' : 'Товар добавлен в избранное');
      });
    } else if (compare) {
      const id = compare.dataset.compareRemove || compare.dataset.compare;
      const remove = state?.comparison.includes(id);
      update({ list: 'comparison', action: remove ? 'remove' : 'add', id }, () => {
        if (compare.dataset.compareRemove) {
          (table.querySelector('[data-compare-remove]') || document.querySelector('#comparison')).focus();
        } else if (!remove) animateFeedback(compare);
        toast(remove ? 'Товар убран из сравнения' : 'Товар добавлен к сравнению');
      });
    }
  });

  shareButton?.addEventListener('click', async () => {
    const ids = (sharedView || state)?.comparison || [];
    if (ids.length < 2) return;
    if (!['https:', 'http:'].includes(location.protocol)) {
      toast('Откройте сайт через сервер, чтобы получить ссылку для сравнения.', 'error');
      return;
    }
    const url = new URL('catalog.html', document.baseURI);
    url.searchParams.set('compare', ids.join(','));
    url.hash = 'comparison';
    try {
      await navigator.clipboard.writeText(url.href);
      shareFallback.hidden = true;
      toast('Ссылка на сравнение скопирована.', 'success');
    } catch {
      const input = document.querySelector('#compare-share-url');
      input.value = url.href;
      shareFallback.hidden = false;
      input.focus();
      input.select();
    }
  });

  if (isShared) {
    renderComparison();
    if (location.hash === '#comparison') {
      requestAnimationFrame(() => document.querySelector('#comparison').scrollIntoView());
    }
  }

  sort?.addEventListener('change', renderFavorites);
  retry?.addEventListener('click', load);
  document.querySelector('#compare-differences')?.addEventListener('change', renderComparison);
  document.querySelector('#compare-clear')?.addEventListener('click', () => {
    update({ list: 'comparison', action: 'clear' }, () => document.querySelector('#comparison').focus());
  });
  document.addEventListener('freq:session-change', () => {
    revision++;
    busy = false;
    apply(null);
    if (favoriteStatus) favoriteStatus.textContent = 'Загружаем избранное…';
    load();
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
})();
