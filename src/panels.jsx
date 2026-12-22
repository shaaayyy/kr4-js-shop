import React, { useEffect, useRef, useState } from 'react';
import { api, find, money, productURL, useShop } from './store';
import { CartRows, cartTotal } from './shop';

function Dialog({ id, title, children }) {
  const ref = useRef(),
    { panel, setPanel } = useShop();
  useEffect(() => {
    const dialog = ref.current;
    if (panel === id && !dialog.open) dialog.showModal();
    else if (panel !== id && dialog.open) dialog.close();
  }, [panel, id]);
  return (
    <dialog
      ref={ref}
      id={id + '-dialog'}
      className={'modal ' + (id === 'account' ? 'account-dialog' : '')}
      aria-labelledby={id + '-title'}
      onClose={() => {
        if (panel === id) setPanel('');
      }}
    >
      <div className="react-dialog-header">
        <h2 id={id + '-title'}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Закрыть"
          onClick={() => setPanel('')}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function CartDialog() {
  const { cart } = useShop();
  return (
    <Dialog id="cart" title="Корзина">
      <CartRows />
      <div className="modal__total">
        Итого <strong>{money(cartTotal(cart))}</strong>
      </div>
      {Object.keys(cart).length > 0 && (
        <a href="order.html" className="button">
          Оформить заказ
        </a>
      )}
    </Dialog>
  );
}
export function AccountDialog() {
  const { account, setAccount, auth, lists, notify, panel } = useShop();
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [tab, setTab] = useState('Обзор');
  const orders = account.orders || [],
    notices = account.notifications || [],
    favorites = (lists.favorites || []).map(find).filter(Boolean);
  useEffect(() => {
    if (!account.profile) setTab('Обзор');
  }, [account.profile?.login]);
  useEffect(() => {
    if (panel !== 'account') setError('');
  }, [panel]);
  async function run(task) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (e) {
      setError(e.message);
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  function sign(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    run(async () => {
      await auth(register ? 'register' : 'login', data);
      form.reset();
      notify(register ? 'Аккаунт создан.' : 'Вы вошли в аккаунт.', 'success');
    });
  }
  const preferences = (route, data) =>
    run(async () => {
      setAccount(await api(route, data));
      notify('Уведомления обновлены.', 'success');
    });
  return (
    <Dialog id="account" title="Личный кабинет">
      {!account.profile ? (
        <form className="account-form" onSubmit={sign}>
          <label className="account-form__field">
            Логин
            <input
              name="login"
              required
              maxLength={60}
              autoComplete="username"
            />
          </label>
          {register && (
            <label className="account-form__field">
              Почта
              <input name="email" type="email" required autoComplete="email" />
            </label>
          )}
          <label className="account-form__field">
            Пароль
            <input
              name="password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete={register ? 'new-password' : 'current-password'}
            />
          </label>
          <button className="button" disabled={busy}>
            {register ? 'Зарегистрироваться' : 'Войти'}
          </button>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              setRegister(!register);
              setError('');
            }}
          >
            {register ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
          </button>
        </form>
      ) : (
        <div className="account-profile">
          <div className="account-profile__header">
            <div className="account-identity">
              <span className="account-avatar" aria-hidden="true">
                {Array.from(account.profile.login)[0]?.toUpperCase()}
              </span>
              <div>
                <h3>{account.profile.login}</h3>
                <p className="muted">{account.profile.email}</p>
              </div>
            </div>
            <button
              className="text-link"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await auth('logout', {});
                  notify('Вы вышли из аккаунта.');
                })
              }
            >
              Выйти
            </button>
          </div>
          <nav className="account-tabs" aria-label="Разделы аккаунта">
            {['Обзор', 'Заказы', 'Избранное', 'Уведомления'].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={tab === name}
                onClick={() => setTab(name)}
              >
                {name}
                {name === 'Уведомления' && notices.some((n) => !n.read) && (
                  <span className="account-count">
                    {notices.filter((n) => !n.read).length}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {tab === 'Обзор' && (
            <div className="account-metrics">
              {[
                ['Заказы', orders.length],
                ['Избранное', favorites.length],
                ['Уведомления', notices.filter((n) => !n.read).length],
              ].map(([label, count]) => (
                <button key={label} onClick={() => setTab(label)}>
                  <strong>{count}</strong>
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
          {tab === 'Заказы' &&
            (orders.length ? (
              <ul className="account-records">
                {orders.map((o) => (
                  <li key={o.id}>
                    <div className="account-record__heading">
                      <strong>Заказ № {o.id}</strong>
                      <span>{money(o.total)}</span>
                    </div>
                    <p>
                      {o.items
                        .map((i) => i.title + ' × ' + i.quantity)
                        .join(', ')}
                    </p>
                    {o.promoCode && (
                      <p>
                        {o.promoCode} · скидка {money(o.discount)}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Пока нет заказов.</p>
            ))}
          {tab === 'Избранное' &&
            (favorites.length ? (
              <ul className="account-favorites">
                {favorites.map((p) => (
                  <li key={p.id}>
                    <a href={productURL(p.id)}>{p.title}</a>
                    <span>{money(p.price)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Избранное пока пусто.</p>
            ))}
          {tab === 'Уведомления' && (
            <>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={!!account.offersEnabled}
                  disabled={busy}
                  onChange={(e) =>
                    preferences('account/preferences', {
                      offersEnabled: e.target.checked,
                    })
                  }
                />{' '}
                Уведомления о скидках
              </label>
              <button
                className="text-link"
                disabled={busy || !notices.some((n) => !n.read)}
                onClick={() =>
                  preferences('account/notifications/read', { id: 'all' })
                }
              >
                Прочитать все
              </button>
              <ul className="account-records">
                {notices.map((n) => (
                  <li key={n.id}>
                    <div className="account-record__heading">
                      <strong>{n.title}</strong>
                      <span className="muted">
                        {n.read ? 'Прочитано' : 'Новое'}
                      </span>
                    </div>
                    {n.productId && (
                      <a href={productURL(n.productId)}>Открыть товар</a>
                    )}{' '}
                    {!n.read && (
                      <button
                        className="text-link"
                        disabled={busy}
                        onClick={() =>
                          preferences('account/notifications/read', {
                            id: n.id,
                          })
                        }
                      >
                        Отметить прочитанным
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {!notices.length && <p>Уведомлений пока нет.</p>}
            </>
          )}
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
export function Support() {
  const { chatOpen, setChatOpen, identity, notify } = useShop();
  const [view, setView] = useState(null),
    [question, setQuestion] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [reload, setReload] = useState(0),
    [loading, setLoading] = useState(false);
  const pending = useRef(null),
    log = useRef(),
    version = useRef(0),
    toggle = useRef(),
    input = useRef();
  useEffect(() => {
    pending.current = null;
    setQuestion('');
    setView(null);
    setBusy(false);
    setError('');
    version.current++;
  }, [identity]);
  useEffect(() => {
    if (!chatOpen) return;
    let active = true;
    setLoading(true);
    setError('');
    api('support/chat')
      .then((result) => {
        if (active) setView(result);
      })
      .catch((error) => {
        if (active) setError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [chatOpen, identity, reload]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [view, chatOpen]);
  useEffect(() => {
    if (chatOpen) input.current?.focus();
  }, [chatOpen]);
  async function send(event) {
    event.preventDefault();
    const message = question.trim();
    if (!message || busy || loading || !view) return;
    if (pending.current?.question !== message)
      pending.current = {
        question: message,
        id: crypto.randomUUID().replaceAll('-', ''),
      };
    const stamp = version.current;
    setBusy(true);
    setError('');
    try {
      const data = await api('support/chat', pending.current);
      if (stamp === version.current) {
        setView(data);
        setQuestion('');
        pending.current = null;
      }
    } catch (e) {
      if (stamp === version.current) {
        setError(e.message);
        notify(e.message, 'error');
      }
    } finally {
      if (stamp === version.current) setBusy(false);
    }
  }
  function close() {
    setChatOpen(false);
    toggle.current?.focus();
  }
  return (
    <aside
      className="support-widget"
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <button
        ref={toggle}
        className="support-widget__toggle"
        aria-expanded={chatOpen}
        aria-controls="support-panel"
        aria-label="Чат с консультантом"
        onClick={() => (chatOpen ? close() : setChatOpen(true))}
      >
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 11.5a8 8 0 0 1-8 8H5l1.3-3.1A8 8 0 1 1 20 11.5Z" />
          <path d="M9 12h6" />
        </svg>
        <span>Чат с консультантом</span>
      </button>
      {chatOpen && (
        <section
          className="support-widget__panel"
          id="support-panel"
          aria-labelledby="support-title"
        >
          <div className="support-widget__header">
            <span className="support-widget__avatar" aria-hidden="true">
              F
            </span>
            <div className="support-widget__identity">
              <h2 id="support-title">Консультант FREQ</h2>
              <p>Автоматические ответы</p>
            </div>
            <button
              className="icon-button support-widget__close"
              aria-label="Закрыть чат"
              onClick={close}
            >
              ×
            </button>
          </div>
          <div className="support-widget__messages" ref={log} role="log">
            <p className="support-widget__message">
              {view?.greeting ||
                (error ? 'История чата недоступна.' : 'Загружаем переписку…')}
            </p>
            {view?.exchanges.map(({ id, question, reply }) => (
              <React.Fragment key={id}>
                <p className="support-widget__message support-widget__message--visitor">
                  {question}
                </p>
                <div className="support-widget__message">
                  <p>{reply.text}</p>
                  {reply.links?.length > 0 && (
                    <ul className="support-widget__links">
                      {reply.links.map((link) => (
                        <li key={link.url}>
                          <a href={link.url}>{link.label}</a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </React.Fragment>
            ))}
          </div>
          {error && (
            <p className="support-widget__feedback" role="alert">
              {error}{' '}
              {!view && (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => setReload((n) => n + 1)}
                >
                  Повторить загрузку
                </button>
              )}
            </p>
          )}
          <form className="support-widget__form" onSubmit={send}>
            <input
              ref={input}
              aria-label="Ваш вопрос"
              placeholder="Задайте интересующий вас вопрос"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              maxLength={500}
            />
            <button
              className="button"
              disabled={busy || loading || !view}
              aria-label="Отправить вопрос"
            >
              {busy ? '…' : '➤'}
            </button>
          </form>
          <div className="support-widget__help">
            <a href="contacts.html#feedback-title">Связаться с магазином</a>
          </div>
        </section>
      )}
    </aside>
  );
}

export function Toast() {
  const { notice } = useShop();
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (notice && el.showPopover && !el.matches(':popover-open'))
      el.showPopover();
    else if (!notice && el.hidePopover && el.matches(':popover-open'))
      el.hidePopover();
  }, [notice]);
  return (
    <div
      ref={ref}
      className={'toast' + (notice ? ' toast--visible' : '')}
      popover="manual"
      role="status"
      data-kind={notice?.kind}
    >
      {notice?.text}
    </div>
  );
}
