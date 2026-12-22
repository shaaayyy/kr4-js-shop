import React from 'react';

export function Footer() {
  return (
    <footer className={'footer'}>
      <div className={'container'}>
        <div className={'footer__grid'}>
          <div className={'footer__intro'}>
            <a
              className={'footer-brand'}
              href={'index.html'}
              aria-label={'FREQ — главная'}
            >
              <span className={'header-brand__icon'}>
                <svg
                  viewBox={'0 0 32 32'}
                  width={'27'}
                  height={'27'}
                  fill={'none'}
                  stroke={'currentColor'}
                  strokeWidth={'2.5'}
                  strokeLinecap={'round'}
                  aria-hidden={'true'}
                >
                  <path d={'M4 13v6m6-12v18m6-22v26m6-22v18m6-12v6'}></path>
                </svg>
              </span>
              <span className={'brand-name'}>FREQ</span>
            </a>
            <p className={'footer__caption'}>
              Синтезаторы и студийное оборудование
            </p>
          </div>
          <nav className={'footer__links'} aria-label={'Навигация в подвале'}>
            <h2>Навигация</h2>
            <ul className={'footer__link-list'}>
              <li>
                <a href={'index.html'}>Главная</a>
              </li>
              <li>
                <a href={'catalog.html'}>Каталог</a>
              </li>
              <li>
                <a href={'about.html'}>О магазине</a>
              </li>
              <li>
                <a href={'contacts.html'}>Контакты</a>
              </li>
            </ul>
          </nav>
          <div className={'footer__contacts'}>
            <h2>Связаться с нами</h2>
            <address className={'footer__contact-list'}>
              <a
                className={'footer__contact-row'}
                href={'contacts.html#location-title'}
              >
                <svg
                  className={'footer__contact-icon'}
                  width={'19'}
                  height={'19'}
                  viewBox={'0 0 24 24'}
                  fill={'none'}
                  stroke={'currentColor'}
                  strokeWidth={'1.7'}
                  strokeLinecap={'round'}
                  strokeLinejoin={'round'}
                  aria-hidden={'true'}
                >
                  <path
                    d={'M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z'}
                  ></path>{' '}
                  <circle cx={'12'} cy={'10'} r={'2.5'}></circle>
                </svg>
                <span>Москва, Пресненская набережная, 2</span>
              </a>
              <div className={'footer__contact-row'}>
                <svg
                  className={'footer__contact-icon'}
                  width={'19'}
                  height={'19'}
                  viewBox={'0 0 24 24'}
                  fill={'none'}
                  stroke={'currentColor'}
                  strokeWidth={'1.7'}
                  strokeLinecap={'round'}
                  strokeLinejoin={'round'}
                  aria-hidden={'true'}
                >
                  <path
                    d={
                      'M5 4h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4c-8 2-17-7-15-15Z'
                    }
                  ></path>
                </svg>
                <span>+7 (495) 258-18-24</span>
              </div>
              <div className={'footer__contact-row'}>
                <svg
                  className={'footer__contact-icon'}
                  width={'19'}
                  height={'19'}
                  viewBox={'0 0 24 24'}
                  fill={'none'}
                  stroke={'currentColor'}
                  strokeWidth={'1.7'}
                  strokeLinecap={'round'}
                  strokeLinejoin={'round'}
                  aria-hidden={'true'}
                >
                  <circle cx={'12'} cy={'12'} r={'8.5'}></circle>{' '}
                  <path d={'M12 7v5l3 2'}></path>
                </svg>
                <span>Ежедневно, 10:00–18:00 по Москве</span>
              </div>
              <div className={'footer__contact-row'}>
                <svg
                  className={'footer__contact-icon'}
                  width={'19'}
                  height={'19'}
                  viewBox={'0 0 24 24'}
                  fill={'none'}
                  stroke={'currentColor'}
                  strokeWidth={'1.7'}
                  strokeLinecap={'round'}
                  strokeLinejoin={'round'}
                  aria-hidden={'true'}
                >
                  <rect
                    x={'3'}
                    y={'5'}
                    width={'18'}
                    height={'14'}
                    rx={'2'}
                  ></rect>{' '}
                  <path d={'m4 7 8 6 8-6'}></path>
                </svg>
                <span>support@freq-shop.example</span>
              </div>
            </address>
            <section
              className={'footer__socials'}
              aria-labelledby={'social-title'}
            >
              <h2 id={'social-title'}>Мы в соцсетях</h2>
              <ul className={'social-links'}>
                <li>
                  <a
                    href={
                      'https://vk.com/search?c%5Bq%5D=FREQ&c%5Bsection%5D=communities'
                    }
                  >
                    ВКонтакте
                  </a>
                </li>
                <li>
                  <a href={'https://t.me/freq_plugins_club'}>Telegram</a>
                </li>
              </ul>
            </section>
          </div>
        </div>
        <div className={'footer__bottom'}>
          <small>© 2026 FREQ. Все права защищены.</small>
        </div>
      </div>
    </footer>
  );
}
