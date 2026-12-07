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

  function renderComparison() {
    const selected = state?.comparison || [];
    document.querySelectorAll('[data-compare]').forEach((button) => {
      const active = selected.includes(button.dataset.compare);
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? '✓ В сравнении' : 'Сравнить';
    });
    if (!table) return;
    const size = selected.length;
    const differences = document.querySelector('#compare-differences');
    const onlyDifferent = size >= 2 && differences.checked;
    const rows = (state?.rows || []).filter((row) => !onlyDifferent || row.different);
    document.querySelector('#compare-jump').hidden = size === 0;
    document.querySelector('#compare-clear').hidden = size === 0;
    document.querySelector('#compare-count').textContent = '(' + size + '/' + limit + ')';
    document.querySelector('#compare-status').textContent = 'В сравнении: ' + size;
    document.querySelector('#compare-differences-label').hidden = size < 2;
    document.querySelector('#compare-note').hidden = !(onlyDifferent && rows.length === 0);
    document.querySelector('#compare-hint').textContent = size
      ? 'Выбрано ' + size + ' из ' + limit + '. На узком экране таблицу можно прокрутить вправо.'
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
    const minimum = Math.min(...state.products.map((item) => item.price));
    const showPriceBadge = size > 1 && state.products.some((item) => item.price > minimum);
    for (const item of state.products) {
      const cell = element('th');
      cell.scope = 'col';
      const link = element('a', '', 'comparison-product');
      link.href = 'product.html?id=' + encodeURIComponent(item.id);
      const img = element('img');
      img.src = 'images/' + encodeURIComponent(item.image);
      img.alt = '';
      img.loading = 'lazy';
      link.append(img, element('span', item.title));
      cell.append(link);
      if (showPriceBadge && item.price === minimum) {
        cell.append(element('span', 'Самая низкая цена', 'comparison-price-badge'));
      }
      const remove = element('button', 'Убрать', 'text-link comparison-remove');
      remove.type = 'button';
      remove.dataset.compareRemove = item.id;
      remove.setAttribute('aria-label', 'Убрать из сравнения: ' + item.title);
      cell.append(remove);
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
      toast('Не удалось загрузить списки. Попробуйте ещё раз.');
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
      if (current === revision) toast(error.message);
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
