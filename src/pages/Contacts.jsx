import React from 'react';
import { SupportButton } from './page-widgets';

export function Contacts() {
  return (
    <main
      tabIndex={'-1'}
      id={'main'}
      className={'page-main page-main--contacts'}
    >
      <nav className={'breadcrumbs container'} aria-label={'Хлебные крошки'}>
        <a href={'index.html'}>Главная</a>
        <span>/</span>
        <span aria-current={'page'}>Контакты</span>
      </nav>
      <section
        className={
          'section section--top container contact-overview contact-overview--stacked'
        }
        id={'contacts'}
        aria-labelledby={'contacts-title'}
      >
        <div className={'contact-overview__heading'}>
          <h1 className={'page-title'} id={'contacts-title'}>
            {' Адрес и контакты'}
            <span className={'accent'}>.</span>
          </h1>
          <p>Вопросы об аппаратуре, подключении и заказах.</p>
        </div>
        <div className={'contact-overview__grid'}>
          <article
            className={'contact-place'}
            aria-labelledby={'location-title'}
          >
            <iframe
              title={'Карта: ТРЦ «Афимолл Сити», Москва'}
              src={
                'https://www.openstreetmap.org/export/embed.html?bbox=37.5314%2C55.7457%2C37.5481%2C55.7526&layer=mapnik&marker=55.749162%2C37.539742'
              }
              loading={'lazy'}
            ></iframe>
            <div className={'contact-place__body'}>
              <h2 id={'location-title'}>Адрес и проезд</h2>
              <address>
                {' 123112, г. Москва, Пресненская набережная, д. 2'}
                <br />
                {'ТРЦ «Афимолл Сити» '}
              </address>
              <p>
                Со станций «Деловой центр» и «Москва-Сити» можно выйти прямо в
                торговый центр.
              </p>
              <div className={'contact-place__links'}>
                <a
                  className={'text-link'}
                  href={
                    'https://www.openstreetmap.org/?mlat=55.749162&mlon=37.539742#map=16/55.749162/37.539742'
                  }
                >
                  Открыть карту
                </a>{' '}
                <a className={'text-link'} href={'https://afimall.ru/how2get/'}>
                  Схема проезда
                </a>
              </div>
            </div>
          </article>
          <section
            className={'contact-feedback'}
            aria-labelledby={'feedback-title'}
          >
            <h2 id={'feedback-title'}>Обратная связь</h2>
            <dl className={'contact-feedback__channels'}>
              <div>
                <dt>Телефон</dt> <dd>+7 (495) 258-18-24</dd>
              </div>
              <div className={'contact-feedback__hours'}>
                <dt>Часы работы</dt> <dd>Ежедневно, 10:00–18:00 по Москве</dd>
              </div>
              <div>
                <dt>Электронная почта</dt>{' '}
                <dd>
                  <a
                    className={'text-link'}
                    href={'mailto:support@freq-shop.example'}
                  >
                    support@freq-shop.example
                  </a>
                </dd>
              </div>
              <div>
                <dt>Соцсети</dt>{' '}
                <dd>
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
                </dd>
              </div>
            </dl>{' '}
            <SupportButton />
          </section>
        </div>
      </section>
    </main>
  );
}
