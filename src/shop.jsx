import React, { useEffect, useMemo, useRef, useState } from 'react';
import { items, find, money, productURL, useShop, api } from './store';

export const params = new URLSearchParams(location.search);
const links = [
  ['index.html', 'Главная'],
  ['catalog.html', 'Каталог'],
  ['about.html', 'О магазине'],
  ['contacts.html', 'Контакты'],
];
export function Header({ page }) {
  const { cart, account, setPanel } = useShop();
  const [open, setOpen] = useState(false);
  const unread = account.notifications?.filter((x) => !x.read).length || 0;
  const activePage = ['favorites.html', 'product.html'].includes(page)
    ? 'catalog.html'
    : page;
  return (
    <>
      <a className="skip-link" href="#main">
        Перейти к содержимому
      </a>
      <header className="header">
        <div className="header__brandbar">
          <div className="container header__inner">
            <a
              className="header-brand"
              href="index.html"
              aria-label="FREQ — главная"
            >
              <span className="header-brand__icon" aria-hidden="true">
                <svg
                  width="27"
                  height="27"
                  viewBox="0 0 32 32"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <path d="M4 13v6m6-12v18m6-22v26m6-22v18m6-12v6" />
                </svg>
              </span>
              <span className="brand-name">FREQ</span>
            </a>
            <div className="header__actions">
              <button
                className="account-button"
                onClick={() => setPanel('account')}
                aria-haspopup="dialog"
              >
                <span className="account-button__icon" aria-hidden="true" />
                <span className="account-button__label">Личный кабинет</span>
                {unread > 0 && (
                  <span
                    className="account-count account-count--header"
                    aria-label={unread + ' непрочитанных'}
                  >
                    {unread}
                  </span>
                )}
              </button>
              <button
                className="cart-button"
                onClick={() => setPanel('cart')}
                aria-haspopup="dialog"
              >
                Корзина{' '}
                <span className="cart-count">
                  {Object.values(cart).reduce((a, b) => a + b, 0)}
                </span>
              </button>
            </div>
            <button
              className="menu-button"
              aria-expanded={open}
              aria-controls="navigation"
              onClick={() => setOpen(!open)}
              aria-label="Меню"
            >
              ☰
            </button>
          </div>
        </div>
        <div className={'header__navrow' + (open ? ' react-nav-open' : '')}>
          <div className="container header__navinner react-nav">
            <form className="header-search" action="catalog.html" role="search">
              <label className="sr-only" htmlFor="site-search">
                Поиск оборудования
              </label>
              <input
                id="site-search"
                type="search"
                name="q"
                placeholder="Поиск оборудования"
                maxLength={100}
              />
              <button type="submit" aria-label="Найти товар">
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="10.5" cy="10.5" r="5.5" />
                  <path d="m15 15 4 4" />
                </svg>
              </button>
            </form>
            <nav
              id="navigation"
              className={open ? 'nav nav--open' : 'nav'}
              aria-label="Основная навигация"
            >
              {links.map(([href, title]) => (
                <a
                  className={
                    'nav__link' +
                    (activePage === href ? ' nav__link--active' : '')
                  }
                  key={href}
                  href={href}
                  aria-current={activePage === href ? 'page' : undefined}
                >
                  {title}
                </a>
              ))}
            </nav>
          </div>
        </div>
      </header>
    </>
  );
}
export function Photo({ item, compact = false }) {
  const images = item.image
    ? [item]
    : (item.members || []).map(find).filter(Boolean);
  const bundle = images.length > 1;
  const className = bundle
    ? 'bundle-art bundle-art--' + images.length
    : 'plugin-photo' +
      (item.category === 'hardware' ? ' plugin-photo--hardware' : '');
  return (
    <div
      className={className + (compact ? ' compact-photo' : '')}
      role={bundle ? 'img' : undefined}
      aria-label={bundle ? item.alt : undefined}
    >
      {images.map((p) => (
        <img
          key={p.id}
          src={'images/' + p.image}
          alt={p === item ? item.alt : ''}
          loading="lazy"
        />
      ))}
    </div>
  );
}
export function Card({ item, compare = false }) {
  const { lists, changeList, listBusy, changeCart } = useShop();
  const fav = lists.favorites?.includes(item.id),
    cmp = lists.comparison?.includes(item.id);
  return (
    <article className="product-card">
      <a className="product-card__art" href={productURL(item.id)}>
        <Photo item={item} />
        {item.badge && <span className="badge">{item.badge}</span>}
      </a>
      <div className="product-card__body">
        <p className="eyebrow">
          {item.type}
          <span>{item.brand}</span>
        </p>
        <div className="product-card__heading">
          <a className="product-card__title" href={productURL(item.id)}>
            {item.title}
          </a>
          <button
            type="button"
            className="favorite-button"
            aria-pressed={!!fav}
            aria-label={'Избранное: ' + item.title}
            disabled={listBusy}
            onClick={() => changeList('favorites', item.id)}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M12 20 4.8 13a4.7 4.7 0 0 1 6.6-6.6l.6.6.6-.6a4.7 4.7 0 0 1 6.6 6.6Z" />
            </svg>
          </button>
        </div>
        <p>{item.description}</p>
        <div className="product-card__bottom">
          <strong>{item.price ? money(item.price) : 'Бесплатно'}</strong>
          <button
            className="button button--small button--outline"
            onClick={() => changeCart(item.id, 1)}
          >
            + В корзину
          </button>
        </div>
        {compare && (
          <button
            className="compare-button"
            aria-pressed={!!cmp}
            disabled={listBusy}
            onClick={() => changeList('comparison', item.id)}
          >
            {cmp ? '✓ В сравнении' : 'Сравнить'}
          </button>
        )}
      </div>
    </article>
  );
}
const groups = [
  ['all', 'Все товары'],
  ['hardware', 'Аппаратные синтезаторы'],
  ['effect', 'Плагины-эмуляции'],
  ['bundle', 'Наборы'],
];
const brands = [...new Set(items.map((p) => p.brand).filter(Boolean))].sort();
function Breadcrumbs({ current, catalog = false }) {
  return (
    <nav className="breadcrumbs container" aria-label="Хлебные крошки">
      <a href="index.html">Главная</a>
      <span aria-hidden="true">/</span>
      {catalog && (
        <>
          <a href="catalog.html">Каталог</a>
          <span aria-hidden="true">/</span>
        </>
      )}
      <span aria-current="page">{current}</span>
    </nav>
  );
}

function ManufacturerPicker({ value, onChange }) {
  const panel = useRef(null);
  const summary = useRef(null);
  const hardware = brands.filter((brand) =>
    items.some((item) => item.brand === brand && item.category === 'hardware'),
  );
  const software = brands.filter((brand) => !hardware.includes(brand));
  useEffect(() => {
    const closeOutside = (event) => {
      if (!panel.current?.contains(event.target) && panel.current)
        panel.current.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  const option = (brand) => (
    <label key={brand} className="manufacturer-picker__option">
      <input
        type="radio"
        name="manufacturer"
        value={brand}
        checked={value === brand}
        onChange={() => onChange(brand)}
        onClick={() => {
          panel.current.open = false;
          summary.current.focus();
        }}
      />
      <span>{brand || 'Все производители'}</span>
    </label>
  );
  return (
    <div className="manufacturer-field">
      <span id="manufacturer-label">Производитель</span>
      <details
        ref={panel}
        className="manufacturer-picker"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && panel.current.open) {
            panel.current.open = false;
            summary.current.focus();
          }
        }}
      >
        <summary
          ref={summary}
          aria-labelledby="manufacturer-label manufacturer-value"
        >
          <span className="manufacturer-picker__icon" aria-hidden="true">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 7h16v13H4zM3 7l2-4h14l2 4M9 12h6" />
            </svg>
          </span>
          <span id="manufacturer-value">{value || 'Все производители'}</span>
          <span className="manufacturer-picker__chevron" aria-hidden="true" />
        </summary>
        <div
          className="manufacturer-picker__options"
          role="group"
          aria-labelledby="manufacturer-label"
        >
          {option('')}
          <div className="manufacturer-picker__group">
            Аппаратные синтезаторы
          </div>
          {hardware.map(option)}
          <div className="manufacturer-picker__group">Программные эмуляции</div>
          {software.map(option)}
        </div>
      </details>
    </div>
  );
}

function CatalogTabs({ favorites = false }) {
  return (
    <nav className="section-tabs container" aria-label="Навигация каталога">
      <a href="catalog.html" aria-current={!favorites ? 'page' : undefined}>
        Товары
      </a>
      <a href="favorites.html" aria-current={favorites ? 'page' : undefined}>
        Избранное
      </a>
    </nav>
  );
}
export function Catalog() {
  const { lists } = useShop();
  const [search, setSearch] = useState(params.get('q') || ''),
    [group, setGroup] = useState(() => {
      const category = params.get('category');
      return groups.some(([id]) => id === category) ? category : 'all';
    }),
    [brand, setBrand] = useState(() => {
      const brand = params.get('brand');
      return brands.includes(brand) ? brand : '';
    }),
    [sort, setSort] = useState(''),
    [price, setPrice] = useState(240000),
    [shown, setShown] = useState(12);
  const shared = params.has('compare');
  const results = items.filter(
    (p) =>
      (group === 'all' || group === p.category) &&
      (!brand || brand === p.brand) &&
      p.price <= price &&
      (p.title + ' ' + p.brand + ' ' + p.description + ' ' + p.type)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  if (sort)
    results.sort((a, b) =>
      sort === 'low' ? a.price - b.price : b.price - a.price,
    );
  const change = (setter, value) => {
    setter(value);
    setShown(12);
  };
  return (
    <main id="main" tabIndex={-1} className="page-main page-main--catalog">
      <Breadcrumbs current="Каталог" />
      <CatalogTabs />
      <section className="section section--top container">
        <h1 className="page-title">
          Каталог оборудования<span className="accent">.</span>
        </h1>
        <div className="catalog-layout">
          <div className="catalog-controls">
            <label className="catalog-control catalog-control--search">
              <span>Поиск в каталоге</span>
              <input
                type="search"
                value={search}
                onChange={(e) => change(setSearch, e.target.value)}
                placeholder="Название товара"
              />
            </label>
            <div
              className="catalog-control"
              role="group"
              aria-labelledby="sort-label"
            >
              <span id="sort-label">Сортировка по цене</span>
              <div className="sort-buttons">
                {[
                  ['high', 'Сначала дороже', [18, 12, 6]],
                  ['low', 'Сначала дешевле', [6, 12, 18]],
                ].map(([value, label, bars]) => (
                  <button
                    key={value}
                    className="sort-button"
                    aria-pressed={sort === value}
                    aria-label={label}
                    title={label}
                    onClick={() => change(setSort, sort === value ? '' : value)}
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 20 20"
                      aria-hidden="true"
                    >
                      {bars.map((bar, i) => (
                        <rect
                          key={i}
                          x={2 + i * 6}
                          y={19 - bar}
                          width="3"
                          height={bar}
                          rx="1"
                          fill="currentColor"
                        />
                      ))}
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <aside className="filters" aria-label="Фильтры каталога">
            <h2>Фильтры</h2>
            <ManufacturerPicker
              value={brand}
              onChange={(value) => change(setBrand, value)}
            />
            <fieldset>
              <legend>Категория</legend>
              {groups.map(([id, label]) => (
                <label className="choice" key={id}>
                  <input
                    type="radio"
                    name="category"
                    checked={group === id}
                    onChange={() => change(setGroup, id)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <label className="field">
              Цена до {money(price)}
              <input
                type="range"
                min="0"
                max="240000"
                step="500"
                value={price}
                onChange={(e) => change(setPrice, +e.target.value)}
              />
            </label>
            <button
              className="text-link"
              onClick={() => {
                setSearch('');
                setGroup('all');
                setBrand('');
                setSort('');
                setPrice(240000);
                setShown(12);
              }}
            >
              Сбросить фильтры
            </button>
          </aside>
          <div
            className="catalog-results"
            role="region"
            aria-label="Результаты поиска по каталогу"
          >
            <div className="catalog-toolbar">
              <p role="status">Найдено: {results.length}</p>
              {(shared || lists.comparison?.length > 0) && (
                <a className="text-link" href="#comparison">
                  К сравнению
                  {!shared && ' (' + (lists.comparison?.length || 0) + '/3)'}
                </a>
              )}
            </div>
            {results.length ? (
              <div className="products-grid products-grid--catalog">
                {results.slice(0, shown).map((item) => (
                  <Card key={item.id} item={item} compare={!shared} />
                ))}
              </div>
            ) : (
              <p className="empty-state">
                Товары не найдены. Измените параметры поиска.
              </p>
            )}
            {results.length > shown && (
              <div className="catalog-more">
                <button
                  className="button button--outline"
                  onClick={() => setShown(shown + 12)}
                >
                  Показать ещё
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
      <Comparison />
    </main>
  );
}
function Comparison() {
  const { lists, changeList, notify, listBusy } = useShop();
  const [only, setOnly] = useState(false),
    [fallback, setFallback] = useState('');
  const shared = params.has('compare');
  const ids = shared
    ? [...new Set((params.get('compare') || '').split(','))]
        .filter(find)
        .slice(0, 3)
    : lists.comparison || [];
  const products = ids.map(find).filter(Boolean);
  useEffect(() => {
    setFallback('');
  }, [ids.join(',')]);
  useEffect(() => {
    if (location.hash === '#comparison')
      document.getElementById('comparison')?.scrollIntoView();
  }, []);
  const spec = (label) => (p) => p.specs?.find((row) => row[0] === label)?.[1];
  const rows = [
    ['Цена', (p) => money(p.price)],
    ['Производитель', (p) => p.brand],
    ['Тип', (p) => p.type],
    ['Назначение', (p) => p.description],
    ...['Клавиатура', 'Полифония', 'Звуковой движок', 'Подключение'].map(
      (x) => [x, spec(x)],
    ),
    ['Аппаратный прототип', (p) => p.prototype],
  ].flatMap(([label, value]) => {
    const values = products.map(value);
    return values.some(Boolean)
      ? [
          {
            label,
            values: values.map((v) => v || '—'),
            different: new Set(values.map((v) => v || '—')).size > 1,
          },
        ]
      : [];
  });
  async function share() {
    const url = new URL('catalog.html', location.href);
    url.searchParams.set('compare', ids.join(','));
    url.hash = 'comparison';
    try {
      await navigator.clipboard.writeText(url.href);
      notify('Ссылка на сравнение скопирована.', 'success');
    } catch {
      setFallback(url.href);
    }
  }
  const min = Math.min(...products.map((p) => p.price));
  const shown =
    only && products.length > 1 ? rows.filter((r) => r.different) : rows;
  return (
    <section className="section container" id="comparison">
      <div className="comparison-heading">
        <div>
          <h2>Сравнение товаров</h2>
          <p>
            {shared
              ? products.length
                ? 'Сравнение по ссылке. Ваш список сохранён отдельно.'
                : 'Товары из ссылки не найдены.'
              : 'Выбрано ' + products.length + ' из 3.'}
          </p>
        </div>
        <div className="comparison-actions">
          {products.length > 1 && (
            <>
              <label className="comparison-differences">
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => setOnly(e.target.checked)}
                />{' '}
                Только отличия
              </label>
              <button
                className="button button--outline button--small"
                onClick={share}
              >
                Поделиться сравнением
              </button>
            </>
          )}
          {shared ? (
            <a className="text-link" href="catalog.html#comparison">
              Моё сравнение
            </a>
          ) : (
            products.length > 0 && (
              <button
                className="text-link"
                disabled={listBusy}
                onClick={() => changeList('comparison')}
              >
                Очистить
              </button>
            )
          )}
        </div>
      </div>
      {fallback && (
        <label className="comparison-share-link">
          Ссылка на сравнение
          <input
            type="url"
            readOnly
            value={fallback}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
      {products.length > 0 && (
        <div
          className="table-wrapper"
          id="compare-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Таблица сравнения товаров"
        >
          <table id="compare-table" className="product-table">
            <caption className="sr-only">
              Характеристики выбранных товаров
            </caption>
            <thead>
              <tr>
                <th scope="col">Характеристика</th>
                {products.map((p) => (
                  <th key={p.id} scope="col">
                    <a className="comparison-product" href={productURL(p.id)}>
                      <Photo item={p} compact />
                      {p.title}
                    </a>
                    {p.price === min && products.some((x) => x.price > min) && (
                      <span className="comparison-price-badge">
                        Самая низкая цена
                      </span>
                    )}
                    {!shared && (
                      <button
                        className="text-link comparison-remove"
                        aria-label={'Убрать из сравнения: ' + p.title}
                        disabled={listBusy}
                        onClick={() => changeList('comparison', p.id)}
                      >
                        Убрать
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.label}
                  className={
                    r.different ? 'comparison-row--different' : undefined
                  }
                >
                  <th scope="row">{r.label}</th>
                  {r.values.map((v, i) => (
                    <td key={products[i].id}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {products.length > 1 && !shown.length && (
        <p>По этим характеристикам различий нет.</p>
      )}
    </section>
  );
}
export function Favorites() {
  const { lists } = useShop();
  const [sort, setSort] = useState('recent');
  const products = [...(lists.favorites || [])]
    .reverse()
    .map(find)
    .filter(Boolean);
  if (sort !== 'recent')
    products.sort((a, b) =>
      sort === 'low' ? a.price - b.price : b.price - a.price,
    );
  return (
    <main id="main" tabIndex={-1} className="page-main page-main--favorites">
      <Breadcrumbs current="Избранное" catalog />
      <CatalogTabs favorites />
      <section className="section section--top container">
        <h1 className="page-title">
          Избранное<span className="accent">.</span>
        </h1>
        <div className="collection-toolbar">
          <p role="status">Сохранено товаров: {products.length}</p>
          {products.length > 0 && (
            <label>
              Порядок
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="recent">Сначала недавние</option>
                <option value="low">Сначала дешевле</option>
                <option value="high">Сначала дороже</option>
              </select>
            </label>
          )}
        </div>
        {products.length ? (
          <div className="products-grid">
            {products.map((item) => (
              <Card key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <p>Список пока пуст.</p>
            <a className="button" href="catalog.html">
              Перейти в каталог
            </a>
          </div>
        )}
      </section>
    </main>
  );
}
export function Product() {
  const item = find(params.get('id') || 'korg-minilogue-xd');
  const { lists, changeList, changeCart, listBusy } = useShop();
  if (!item)
    return (
      <main id="main" className="container section">
        <h1>Товар не найден</h1>
        <a href="catalog.html">Вернуться в каталог</a>
      </main>
    );
  const family = (p) => (p.type === 'КОМПРЕССИЯ' ? 'КОМПРЕССОР' : p.type);
  const members = (p) => (p.members || []).map(find).filter(Boolean);
  const related = items
    .filter(
      (p) =>
        p.id !== item.id &&
        p.category === item.category &&
        (item.category === 'bundle'
          ? members(p).some((x) =>
              members(item).some((y) => family(x) === family(y)),
            )
          : family(p) === family(item)),
    )
    .sort(
      (a, b) => Math.abs(a.price - item.price) - Math.abs(b.price - item.price),
    );
  const suggested = [
    ...new Set(
      [
        related.find((p) => p.price < item.price),
        related.find((p) => p.price > item.price),
        ...related,
      ].filter(Boolean),
    ),
  ]
    .slice(0, 3)
    .sort((a, b) => a.price - b.price);
  const favorite = lists.favorites?.includes(item.id);
  return (
    <main className="page-main page-main--product" tabIndex={-1} id="main">
      <Breadcrumbs current="Товар" catalog />
      <section className="section section--top container">
        <div className="product-detail">
          <div className="product-detail__art" id="product-art">
            <Photo item={item} />
          </div>
          <div>
            <p className="eyebrow">
              {item.brand} / {item.type}
            </p>
            <h1 className="page-title">{item.title}</h1>
            <p className="lead">{item.description}</p>
            <p className="product-detail__price">
              {item.price ? money(item.price) : 'Бесплатно'}
            </p>
            <div className="product-detail__actions">
              <button className="button" onClick={() => changeCart(item.id, 1)}>
                Добавить в корзину
              </button>
              <button
                className="button button--outline"
                aria-pressed={!!favorite}
                disabled={listBusy}
                onClick={() => changeList('favorites', item.id)}
              >
                {favorite ? '♥ В избранном' : '♡ В избранное'}
              </button>
            </div>
            <p className="muted">
              {item.category === 'hardware'
                ? 'Физический товар. Для заказа нужен адрес доставки.'
                : 'Цифровой товар. Адрес доставки не нужен.'}
            </p>
            <a className="text-link" href="#specs">
              {item.members ? 'Посмотреть состав' : 'Посмотреть характеристики'}
            </a>
          </div>
        </div>
        <section className="section" id="specs">
          <h2>
            {item.members
              ? 'Состав набора'
              : item.prototype
                ? 'Аппаратный прототип'
                : 'Характеристики'}
          </h2>
          {item.prototype && <p>{item.prototype}</p>}
          {item.specs && (
            <div className="table-wrapper">
              <table className="product-table gear-specs">
                <tbody>
                  {item.specs.map(([label, value]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {item.members && (
            <ul className="bundle-contents">
              {members(item).map((p) => (
                <li key={p.id}>
                  <a href={productURL(p.id)}>{p.title}</a>
                  <span>{money(p.price)} по отдельности</span>
                </li>
              ))}
            </ul>
          )}
          {item.url && (
            <a className="text-link" href={item.url}>
              Документация производителя
            </a>
          )}
        </section>
        {suggested.length > 0 && (
          <section
            className="section related-products"
            aria-labelledby="related-title"
          >
            <div className="related-products__heading">
              <h2 id="related-title">Похожие товары</h2>
              <p className="muted">Товары того же типа с близкими ценами.</p>
            </div>
            <div className="related-products__grid" id="related-grid">
              {suggested.map((p) => (
                <article className="related-card" key={p.id}>
                  <a className="related-card__link" href={productURL(p.id)}>
                    <Photo item={p} compact />
                    <div className="related-card__body">
                      <p className="related-card__meta">
                        {p.brand} · {p.type}
                      </p>
                      <h3>{p.title}</h3>
                      <strong>{p.price ? money(p.price) : 'Бесплатно'}</strong>
                      <p className="related-card__difference">
                        {p.price === item.price
                          ? 'Та же цена'
                          : 'На ' +
                            money(Math.abs(p.price - item.price)) +
                            (p.price < item.price ? ' дешевле' : ' дороже')}
                      </p>
                    </div>
                  </a>
                </article>
              ))}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}

export function CartRows() {
  const { cart, changeCart } = useShop();
  return Object.keys(cart).length ? (
    Object.entries(cart).map(([id, count]) => (
      <div className="cart-row" key={id}>
        <div>
          <a href={productURL(id)}>{find(id).title}</a>
          <small>
            {money(find(id).price)} × {count}
          </small>
        </div>
        <div className="cart-row__controls">
          <button
            className="icon-button"
            aria-label="Уменьшить количество"
            onClick={() => changeCart(id, -1)}
          >
            −
          </button>
          <span>{count}</span>
          <button
            className="icon-button"
            aria-label="Увеличить количество"
            onClick={() => changeCart(id, 1)}
          >
            +
          </button>
          <button
            className="icon-button"
            aria-label="Удалить товар"
            onClick={() => changeCart(id, -count)}
          >
            ×
          </button>
        </div>
      </div>
    ))
  ) : (
    <p className="empty-state">Ваша корзина пуста.</p>
  );
}
export const cartTotal = (cart) =>
  Object.entries(cart).reduce(
    (sum, [id, count]) => sum + find(id).price * count,
    0,
  );
export function Order() {
  const { cart, setCart, account, notify, refresh } = useShop();
  const [code, setCode] = useState(''),
    [quote, setQuote] = useState(null),
    [promoMessage, setPromoMessage] = useState(''),
    [receipt, setReceipt] = useState(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState('');
  const pending = useRef();
  const orderItems = useMemo(
    () =>
      Object.entries(cart).map(([productId, quantity]) => ({
        productId,
        quantity,
      })),
    [cart],
  );
  const signature = JSON.stringify(orderItems),
    applied =
      quote?.signature === signature &&
      quote.promoCode === code.trim().toUpperCase()
        ? quote
        : null;
  const quoteInput = useRef();
  quoteInput.current = { signature, code: code.trim().toUpperCase() };
  const hardware = orderItems.some(
    (x) => find(x.productId).category === 'hardware',
  );
  useEffect(() => {
    setQuote(null);
    setPromoMessage('');
  }, [signature]);
  async function apply(event) {
    event.preventDefault();
    if (busy) return;
    const requested = quoteInput.current;
    setBusy('promo');
    setQuote(null);
    try {
      const data = await api('orders/quote', {
        items: orderItems,
        promoCode: code,
      });
      if (
        requested.signature !== quoteInput.current.signature ||
        requested.code !== quoteInput.current.code
      )
        return;
      setQuote({ ...data, signature });
      const message =
        'Промокод ' +
        data.promoCode +
        ' применён. Скидка ' +
        money(data.discount) +
        '.';
      setPromoMessage(message);
      notify(message, 'success');
    } catch (e) {
      if (
        requested.signature !== quoteInput.current.signature ||
        requested.code !== quoteInput.current.code
      )
        return;
      setPromoMessage(e.message);
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setError('');
    if (!orderItems.length) {
      notify('Корзина пуста.', 'error');
      return;
    }
    if (code.trim() && !applied) {
      notify('Примените промокод или очистите поле.', 'error');
      return;
    }
    const input = {
        ...Object.fromEntries(new FormData(form)),
        items: orderItems,
        promoCode: applied?.promoCode || '',
      },
      key = JSON.stringify(input);
    if (pending.current?.key !== key)
      pending.current = { key, id: crypto.randomUUID() };
    setBusy('order');
    try {
      const data = await api('orders', {
        ...input,
        requestId: pending.current.id,
      });
      setReceipt(data);
      pending.current = null;
      setCart((current) => {
        const next = { ...current };
        for (const { productId, quantity } of orderItems) {
          if ((next[productId] || 0) <= quantity) delete next[productId];
          else next[productId] -= quantity;
        }
        return next;
      });
      setCode('');
      form.reset();
      refresh();
      notify('Заказ № ' + data.id + ' оформлен.', 'success');
    } catch (e) {
      setError(e.message);
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  }
  return (
    <main className="page-main page-main--order" tabIndex={-1} id="main">
      <Breadcrumbs current="Заказ" />
      <section className="section section--top container">
        <h1 className="page-title">
          Оформление заказа<span className="accent">.</span>
        </h1>
        <p className="lead">
          Заполните контактные данные и проверьте состав корзины.
        </p>
        <div className="order-layout">
          <section>
            <h2>Контактные данные</h2>
            <form
              className="order-form"
              id="order-form"
              onSubmit={submit}
              onInvalid={(event) =>
                notify(
                  (event.target.labels?.[0]?.textContent || 'Поле') +
                    ': ' +
                    event.target.validationMessage,
                  'error',
                )
              }
            >
              <label className="field">
                Ваше имя *
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={100}
                  defaultValue={account.profile?.login}
                />
              </label>
              <label className="field">
                Электронная почта *
                <input
                  name="email"
                  type="email"
                  required
                  defaultValue={account.profile?.email}
                />
              </label>
              <label className="field">
                Телефон
                <input name="phone" type="tel" autoComplete="tel" />
              </label>
              {hardware ? (
                <div className="field order-form__wide" id="delivery-fields">
                  <h3>Доставка аппаратуры</h3>
                  <label>
                    Город доставки *
                    <input
                      name="city"
                      autoComplete="address-level2"
                      required
                      maxLength={120}
                    />
                  </label>
                  <label>
                    Адрес доставки *
                    <input
                      name="address"
                      autoComplete="street-address"
                      required
                      minLength={3}
                      maxLength={240}
                    />
                  </label>
                </div>
              ) : (
                orderItems.length > 0 && (
                  <p className="muted order-form__wide">
                    Для цифровых товаров адрес доставки не нужен.
                  </p>
                )
              )}
              <label className="field order-form__wide">
                Комментарий
                <textarea name="comment" maxLength={1000} rows={4} />
              </label>
              <div className="order-form__wide">
                <button className="button" disabled={!!busy}>
                  Оформить заказ
                </button>
              </div>
              {error && (
                <p
                  className="form-success form-success--error order-form__wide"
                  role="alert"
                >
                  {error}
                </p>
              )}
              {receipt && (
                <p className="form-success order-form__wide" role="status">
                  Заказ № {receipt.id} оформлен. Сумма: {money(receipt.total)}.
                </p>
              )}
            </form>
          </section>
          <aside className="order-summary">
            <h2>Состав корзины</h2>
            <CartRows />
            <form className="promo-form" onSubmit={apply}>
              <label htmlFor="promo-code">Промокод</label>
              <div className="promo-form__controls">
                <input
                  id="promo-code"
                  value={code}
                  maxLength={24}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setQuote(null);
                    setPromoMessage('');
                  }}
                />
                <button className="button button--outline" disabled={!!busy}>
                  Применить
                </button>
              </div>
              {promoMessage && <p role="status">{promoMessage}</p>}
            </form>
            {applied && (
              <>
                <div className="order-price-line">
                  Товары <span>{money(applied.subtotal)}</span>
                </div>
                <div className="order-price-line order-price-line--discount">
                  Скидка <span>−{money(applied.discount)}</span>
                </div>
              </>
            )}
            <div className="modal__total">
              Итого <strong>{money(applied?.total ?? cartTotal(cart))}</strong>
            </div>
            {hardware && (
              <p className="muted">Доставка рассчитывается отдельно.</p>
            )}
            <a className="text-link" href="catalog.html">
              Вернуться в каталог
            </a>
          </aside>
        </div>
      </section>
    </main>
  );
}
