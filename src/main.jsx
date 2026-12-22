import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ShopProvider, find } from './store';
import { Header, Catalog, Favorites, Product, Order, params } from './shop';
import { Home } from './pages/Home';
import { About } from './pages/About';
import { Contacts } from './pages/Contacts';
import { Footer } from './pages/Footer';
import { AccountDialog, CartDialog, Support, Toast } from './panels';
import './react.css';

const page =
  location.pathname.toLowerCase().replace(/\/$/, '').split('/').pop() ||
  'index.html';
const titles = {
  'index.html': 'Синтезаторы и студийное оборудование',
  'catalog.html': 'Каталог оборудования',
  'favorites.html': 'Избранное',
  'about.html': 'О магазине',
  'contacts.html': 'Контакты',
  'order.html': 'Оформление заказа',
  'product.html':
    find(params.get('id') || 'korg-minilogue-xd')?.title || 'Товар не найден',
};
function BackToTop() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    function update() {
      const range = document.documentElement.scrollHeight - innerHeight;
      setProgress(range > 0 && scrollY > 230 ? (100 * scrollY) / range : 0);
    }
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
    return () => {
      removeEventListener('scroll', update);
      removeEventListener('resize', update);
    };
  }, []);
  return (
    progress > 0 && (
      <button
        className="back-to-top"
        type="button"
        aria-label="Наверх страницы"
        style={{ '--scroll-progress': Math.min(100, progress) + '%' }}
        onClick={() => {
          document
            .querySelector('.header-brand')
            ?.focus({ preventScroll: true });
          scrollTo({
            top: 0,
            behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
              ? 'instant'
              : 'smooth',
          });
        }}
      >
        <span className="back-to-top__progress" aria-hidden="true" />
        <svg
          className="back-to-top__icon"
          width="26"
          height="26"
          viewBox="0 0 26 26"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6.5 10 6.5-6 6.5 6" />
          <path d="M8 17v4m5-9v9m5-6v6" />
        </svg>
      </button>
    )
  );
}

function App() {
  useEffect(() => {
    document.title = (titles[page] || 'Магазин') + ' — FREQ';
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    if (reduce.matches) return;
    const animate = (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = event.target.closest('.header a,.section-tabs a,.footer a');
      if (
        !link ||
        link.target ||
        link.origin !== location.origin ||
        link.pathname === location.pathname
      )
        return;
      const main = document.querySelector('main');
      if (!main?.animate) return;
      event.preventDefault();
      main
        .animate(
          [
            { opacity: 1, transform: 'translateY(0)' },
            { opacity: 0.2, transform: 'translateY(-5px)' },
          ],
          { duration: 140, fill: 'forwards' },
        )
        .finished.then(() => location.assign(link.href));
    };
    document.addEventListener('click', animate);
    return () => document.removeEventListener('click', animate);
  }, []);
  const Screen =
    {
      'index.html': Home,
      'about.html': About,
      'contacts.html': Contacts,
      'catalog.html': Catalog,
      'favorites.html': Favorites,
      'product.html': Product,
      'order.html': Order,
    }[page] || Home;
  return (
    <ShopProvider>
      <Header page={page} />
      <Screen />
      <Footer />
      <CartDialog />
      <AccountDialog />
      <Support />
      <BackToTop />
      <Toast />
    </ShopProvider>
  );
}
createRoot(document.getElementById('root')).render(<App />);
