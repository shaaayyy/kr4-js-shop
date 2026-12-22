import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { find } from '../shared/catalog.js';
export { items, find } from '../shared/catalog.js';

export const money = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
export const productURL = (id) => 'product.html?id=' + encodeURIComponent(id);
export async function api(route, body) {
  let response;
  try {
    response = await fetch(
      '/api/' + route,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw new Error('Не удалось связаться с сервером FREQ.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Ошибка сервера.');
  return result;
}
const Context = createContext();
export const useShop = () => useContext(Context);
const empty = { favorites: [], comparison: [] };
function initialCart() {
  try {
    return Object.fromEntries(
      Object.entries(
        JSON.parse(localStorage.getItem('freq-cart') || '{}'),
      ).filter(
        ([id, n]) => find(id) && Number.isInteger(n) && n >= 1 && n <= 99,
      ),
    );
  } catch {
    return {};
  }
}
export function ShopProvider({ children }) {
  const [cart, setCart] = useState(initialCart),
    [lists, setLists] = useState(empty),
    [account, setAccount] = useState({ profile: null });
  const [notice, setNotice] = useState(null),
    [panel, setPanel] = useState(''),
    [chatOpen, setChatOpen] = useState(false);
  const [identity, setIdentity] = useState(0),
    [listBusy, setListBusy] = useState(false),
    [listsReady, setListsReady] = useState(false);
  const timer = useRef(),
    lock = useRef(false),
    revision = useRef(0),
    readRevision = useRef(0),
    listRevision = useRef(0);
  const notify = useCallback((text, kind = 'info') => {
    clearTimeout(timer.current);
    setNotice({ text, kind });
    timer.current = setTimeout(
      () => setNotice(null),
      kind === 'error' ? 6500 : 4500,
    );
  }, []);
  const refresh = useCallback(async () => {
    const stamp = revision.current;
    const read = ++readRevision.current;
    const write = listRevision.current;
    try {
      const [view, data] = await Promise.all([
        api('account'),
        api('collections'),
      ]);
      if (stamp !== revision.current || read !== readRevision.current) return;
      let legacy = [];
      try {
        const saved = JSON.parse(
          localStorage.getItem('freq-favorites') || '[]',
        );
        if (Array.isArray(saved)) legacy = [...new Set(saved.filter(find))];
      } catch {}
      const next = legacy.length
        ? await api('collections', {
            list: 'favorites',
            action: 'import',
            ids: legacy,
          })
        : data;
      if (stamp !== revision.current || read !== readRevision.current) return;
      if (legacy.length)
        try {
          localStorage.removeItem('freq-favorites');
        } catch {}
      if (write === listRevision.current) {
        setLists(next);
        setListsReady(true);
      }
      setAccount(view);
    } catch (error) {
      if (stamp === revision.current) notify(error.message, 'error');
    }
  }, [notify]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    try {
      localStorage.setItem('freq-cart', JSON.stringify(cart));
    } catch {}
  }, [cart]);
  const changeCart = (id, change) => {
    const quantity = (cart[id] || 0) + change;
    if (quantity > 99) {
      notify('Не больше 99 единиц одного товара.', 'error');
      return;
    }
    setCart((current) => {
      const next = { ...current };
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      return next;
    });
    if (change > 0) notify(find(id).title + ' добавлен в корзину.', 'success');
  };
  async function changeList(list, id) {
    if (lock.current) return;
    if (!listsReady) {
      await refresh();
      return;
    }
    const stamp = revision.current;
    const action = id
      ? lists[list]?.includes(id)
        ? 'remove'
        : 'add'
      : 'clear';
    listRevision.current++;
    lock.current = true;
    setListBusy(true);
    try {
      const next = await api('collections', { list, action, id });
      if (stamp !== revision.current) return;
      listRevision.current++;
      setLists(next);
      notify(
        action === 'clear'
          ? 'Сравнение очищено.'
          : action === 'remove'
            ? 'Товар удалён из списка.'
            : 'Товар добавлен в список.',
        'success',
      );
    } catch (error) {
      if (stamp === revision.current) notify(error.message, 'error');
    } finally {
      lock.current = false;
      setListBusy(false);
    }
  }
  async function auth(route, form) {
    await api(route, form);
    revision.current++;
    setIdentity(revision.current);
    setListsReady(false);
    setLists(empty);
    setAccount({ profile: null });
    await refresh();
  }
  return (
    <Context.Provider
      value={{
        cart,
        setCart,
        changeCart,
        lists,
        changeList,
        listBusy,
        account,
        setAccount,
        auth,
        identity,
        refresh,
        notice,
        notify,
        panel,
        setPanel,
        chatOpen,
        setChatOpen,
      }}
    >
      {children}
    </Context.Provider>
  );
}
