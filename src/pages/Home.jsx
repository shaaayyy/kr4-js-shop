import React from 'react';
import { FeaturedProducts, SupportButton } from './page-widgets';

export function Home() {
  return (
    <main tabIndex={'-1'} id={'main'} className={'page-main page-main--home'}>
      <section className={'hero container'}>
        <div className={'hero__copy'}>
          <h1>
            Аппаратные
            <br />
            <em>синтезаторы</em>
          </h1>
          <p>
            Аналоговые, цифровые и гибридные инструменты для студии и сцены.
          </p>
          <div className={'hero__actions'}>
            <a className={'button'} href={'catalog.html?category=hardware'}>
              Смотреть аппаратуру
            </a>
            <a className={'text-link'} href={'catalog.html?category=effect'}>
              Эмуляции оборудования
            </a>
          </div>
        </div>
        <div className={'hero__visual'}>
          <div className={'hero__orb'}></div>
          <a
            className={'hero__plugin hero__gear'}
            href={'product.html?id=korg-minilogue-xd'}
          >
            <img
              src={'images/korg-minilogue-xd.jpg'}
              srcSet={
                'images/korg-minilogue-xd-480.jpg 480w, images/korg-minilogue-xd.jpg 820w'
              }
              sizes={'(min-width: 1296px) 502px, (min-width: 768px) 42vw, 90vw'}
              width={'820'}
              height={'403'}
              alt={
                'Чёрный синтезатор Korg minilogue xd показан под углом: впереди белые и чёрные клавиши, на наклонной панели видны ряды регуляторов и переключателей.'
              }
            />{' '}
            <span>Korg minilogue xd</span>
          </a>
        </div>
      </section>
      <section
        className={'section container'}
        id={'popular'}
        aria-labelledby={'popular-title'}
      >
        <div className={'section__heading'}>
          <h2 id={'popular-title'}>Синтезаторы в каталоге</h2>
          <a className={'text-link'} href={'catalog.html?category=hardware'}>
            Вся аппаратура
          </a>
        </div>
        <FeaturedProducts />
      </section>
      <section
        className={'section container contact-overview'}
        id={'home-contacts'}
        aria-labelledby={'home-contacts-title'}
      >
        <div className={'contact-overview__heading'}>
          <h2 className={'home-contact-title'} id={'home-contacts-title'}>
            {' Адрес и контакты'}
            <span className={'accent'}>.</span>
          </h2>
          <p>Вопросы об аппаратуре, подключении и заказах.</p>
        </div>
        <div className={'contact-overview__grid'}>
          <article className={'contact-place'}>
            <iframe
              title={'Карта: ТРЦ «Афимолл Сити», Москва'}
              src={
                'https://www.openstreetmap.org/export/embed.html?bbox=37.5314%2C55.7457%2C37.5481%2C55.7526&layer=mapnik&marker=55.749162%2C37.539742'
              }
              loading={'lazy'}
            ></iframe>
            <div className={'contact-place__body'}>
              <h3 id={'home-location-title'}>Адрес и проезд</h3>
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
          <aside
            className={'contact-feedback'}
            aria-labelledby={'home-feedback-title'}
          >
            <h3 id={'home-feedback-title'}>Обратная связь</h3>
            <dl className={'contact-feedback__channels'}>
              <div>
                <dt>Телефон</dt> <dd>+7 (495) 258-18-24</dd>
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
                  <a
                    className={'text-link'}
                    href={'https://t.me/freq_plugins_club'}
                  >
                    Telegram
                  </a>
                </dd>
              </div>
            </dl>
            <div className={'contact-feedback__hours'}>
              <h4>Часы работы</h4>
              <p>Ежедневно, 10:00–18:00 по Москве</p>
            </div>
            <SupportButton />
          </aside>
        </div>
      </section>
      <section className={'section container'} id={'faq'}>
        <h2>Аппаратура и плагины</h2>
        <div className={'faq'}>
          <details>
            <summary>Как записать аппаратный синтезатор?</summary>
            <p>
              {
                ' Подключите линейный аудиовыход синтезатора к линейному входу аудиоинтерфейса и выберите этот вход на дорожке записи. Для передачи нот можно использовать MIDI, если инструмент поддерживает нужное подключение. '
              }
            </p>
          </details>
          <details>
            <summary>Какие плагины есть в каталоге?</summary>
            <p>
              {
                ' Оставлены программные модели конкретных аппаратных устройств или их алгоритмов. В каждой карточке указано, какая аппаратура послужила прототипом. '
              }
            </p>
          </details>
          <details>
            <summary>Как оформить заказ на аппаратуру?</summary>
            <p>
              {
                ' Добавьте синтезатор в корзину и укажите город и адрес доставки в форме заказа. Сайт рассчитает стоимость товаров. Заказ сохраняется на сервере магазина. '
              }
            </p>
          </details>
          <details>
            <summary>Можно ли управлять синтезатором из FL Studio?</summary>
            <p>
              {
                ' Если ваша модель принимает MIDI, в FL Studio можно отправлять ей ноты через подходящий MIDI-порт. Для записи звука используйте отдельное аудиоподключение либо USB-аудио, если инструмент его поддерживает. '
              }
            </p>
          </details>
          <details>
            <summary>Как сравнить несколько синтезаторов?</summary>
            <p>
              {
                ' Откройте каталог и отметьте до трёх моделей кнопкой «Сравнить». В таблице появятся клавиатура, полифония, тип звукового движка и цена. '
              }
            </p>
          </details>
        </div>
      </section>
    </main>
  );
}
