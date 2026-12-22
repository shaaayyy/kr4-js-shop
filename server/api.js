import express from 'express';
import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
import { pbkdf2 as derive, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { items as storefrontCatalog } from '../shared/catalog.js';

const hash = (password, salt) =>
  promisify(derive)(password, salt, 600000, 32, 'sha256');
// The browser and the server read the same catalog; orders still use server-side prices.
export const catalog = storefrontCatalog.map(
  ({ members, badge, url, ...product }) => ({
    ...product,
    ...(members && { items: members }),
  }),
);
const products = new Map(catalog.map((p) => [p.id, p]));
const token = (bytes = 16) => randomBytes(bytes).toString('hex');
const rubles = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : undefined);
const emailOK = (value) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
const ttl = 7 * 86400;

export function priceOrder(input, requireCode = false) {
  const { items, promoCode } = input;
  if (!Array.isArray(items) || !items.length || items.length > catalog.length)
    fail(400, 'Проверьте корзину: для заказа нужен хотя бы один товар.');
  const used = new Set();
  let hardware = 0,
    digital = 0;
  const lines = items.map((item) => {
    const { productId, quantity } = item || {};
    const p = products.get(productId);
    if (
      !p ||
      used.has(productId) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    )
      fail(400, 'Проверьте товары и количество в корзине.');
    used.add(productId);
    if (p.category === 'hardware') hardware += p.price * quantity;
    else digital += p.price * quantity;
    return { productId, quantity, title: p.title, unitPrice: p.price };
  });
  const code = text(promoCode).toUpperCase();
  const subtotal = hardware + digital;
  let discount = 0;
  if (code === 'FREQ10') discount = Math.round(subtotal * 0.1);
  else if (
    code === 'PLUGIN15' &&
    lines.some((x) => products.get(x.productId).category !== 'hardware')
  )
    discount = Math.round(digital * 0.15);
  else if (code === 'GEAR5' && hardware) discount = Math.round(hardware * 0.05);
  else if (code === 'PLUGIN15')
    fail(400, 'PLUGIN15 действует только на цифровые плагины и наборы.');
  else if (code === 'GEAR5') fail(400, 'GEAR5 действует только на аппаратуру.');
  else if (code) fail(400, 'Промокод не найден. Проверьте написание.');
  else if (requireCode) fail(400, 'Введите промокод.');
  return {
    subtotal,
    discount,
    promoCode: code,
    total: subtotal - discount,
    lines,
    hardware: hardware > 0,
  };
}

export function createAPI(path, { logError = console.error } = {}) {
  const db = {
    accounts: {},
    orders: {},
    supportChats: {},
    collections: {},
    prices: {},
    priceDrops: {},
  };
  try {
    Object.assign(db, JSON.parse(readFileSync(path, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  let committed = structuredClone(db);
  const save = () => {
    try {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const next = structuredClone(db);
      writeFileSync(path + '.tmp', JSON.stringify(next), { mode: 0o600 });
      renameSync(path + '.tmp', path);
      committed = next;
    } catch (error) {
      Object.assign(db, structuredClone(committed));
      throw error;
    }
  };
  for (const p of catalog) {
    const old = own(db.prices, p.id);
    if (old > p.price)
      db.priceDrops[p.id] = {
        id: 'price:' + token(),
        oldPrice: old,
        date: new Date().toISOString(),
      };
    else if (old !== p.price) delete db.priceDrops[p.id];
    db.prices[p.id] = p.price;
  }
  save();
  const sessions = new Map();
  const api = express.Router();
  const cookie = (req, name) =>
    (req.headers.cookie || '')
      .split(/;\s*/)
      .find((c) => c.startsWith(name + '='))
      ?.slice(name.length + 1);
  const setCookie = (res, name, value, maxAge) =>
    res.cookie(name, value, {
      httpOnly: true,
      sameSite: 'strict',
      maxAge: maxAge * 1000,
      path: '/',
    });
  const login = (req) => {
    const key = cookie(req, 'freq_session');
    const session = sessions.get(key);
    if (!session) return '';
    if (session.expires <= Date.now()) {
      sessions.delete(key);
      return '';
    }
    return session.login;
  };
  const visitor = (req, res, name) => {
    const signed = login(req);
    if (signed) return 'account:' + signed;
    let id = cookie(req, name);
    if (!/^[a-f0-9]{32}$/.test(id || '')) {
      id = token();
      setCookie(res, name, id, 30 * 86400);
    }
    return 'guest:' + id;
  };
  const start = (req, res, key, profile) => {
    sessions.delete(cookie(req, 'freq_session'));
    for (const [id, session] of sessions)
      if (session.expires <= Date.now()) sessions.delete(id);
    const id = token(32);
    sessions.set(id, { login: key, expires: Date.now() + ttl * 1000 });
    setCookie(res, 'freq_session', id, ttl);
    res.json({ profile });
  };
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (
      req.method === 'POST' &&
      (req.get('Sec-Fetch-Site') === 'cross-site' ||
        (req.get('Origin') &&
          req.get('Origin') !== 'http://' + req.get('Host')))
    )
      return next(
        Object.assign(new Error('Запрос с другого сайта отклонён.'), {
          status: 403,
        }),
      );
    if (req.method === 'POST' && !req.is('application/json'))
      return next(Object.assign(new Error('Ожидается JSON.'), { status: 415 }));
    next();
  });
  api.use(express.json({ limit: '16kb' }));
  api.use((req, _res, next) => {
    if (
      req.method === 'POST' &&
      (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))
    )
      return next(
        Object.assign(new Error('Некорректные данные запроса.'), {
          status: 400,
        }),
      );
    next();
  });
  api.get('/products', (_, res) => res.json(catalog));
  api.get('/session', (req, res) =>
    res.json({ profile: own(db.accounts, login(req))?.profile || null }),
  );
  api.post('/register', async (req, res) => {
    const name = text(req.body.login),
      email = text(req.body.email),
      password = req.body.password;
    if (
      !name ||
      name.length > 60 ||
      !emailOK(email) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    )
      fail(
        400,
        'Введите логин, корректную почту и пароль от 8 до 128 символов.',
      );
    const key = name.toLowerCase(),
      salt = randomBytes(16);
    const digest = await hash(password, salt);
    if (own(db.accounts, key)) fail(409, 'Этот логин уже зарегистрирован.');
    const profile = { login: name, email };
    Object.defineProperty(db.accounts, key, {
      value: {
        profile,
        salt: salt.toString('base64'),
        hash: digest.toString('base64'),
      },
      enumerable: true,
      writable: true,
      configurable: true,
    });
    save();
    res.status(201);
    start(req, res, key, profile);
  });
  api.post('/login', async (req, res) => {
    const key = text(req.body.login).toLowerCase(),
      user = own(db.accounts, key),
      password = req.body.password;
    if (
      !user ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128 ||
      !timingSafeEqual(
        Buffer.from(user.hash, 'base64'),
        await hash(password, Buffer.from(user.salt, 'base64')),
      )
    )
      fail(401, 'Проверьте логин и пароль.');
    start(req, res, key, user.profile);
  });
  api.post('/logout', (req, res) => {
    sessions.delete(cookie(req, 'freq_session'));
    setCookie(res, 'freq_session', '', 0);
    res.json({ profile: null });
  });
  api.post('/orders/quote', (req, res) => {
    const { lines, hardware, ...price } = priceOrder(req.body, true);
    res.json(price);
  });
  api.post('/orders', (req, res) => {
    const { lines, hardware, ...price } = priceOrder(req.body);
    const { requestId } = req.body,
      owner = login(req);
    const input = {
      name: text(req.body.name),
      email: text(req.body.email),
      phone: text(req.body.phone),
      city: hardware ? text(req.body.city) : '',
      address: hardware ? text(req.body.address) : '',
      comment: text(req.body.comment),
      items: lines.map(({ productId, quantity }) => ({ productId, quantity })),
      promoCode: price.promoCode,
    };
    if (
      typeof requestId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId)
    )
      fail(400, 'Не удалось создать номер запроса.');
    if (input.name.length < 2 || input.name.length > 100)
      fail(400, 'Имя должно содержать от 2 до 100 символов.');
    if (!emailOK(input.email))
      fail(400, 'Введите корректный адрес электронной почты.');
    if (input.phone && !/^[+0-9 ()-]{7,22}$/.test(input.phone))
      fail(400, 'Введите корректный телефон.');
    if (input.comment.length > 1000) fail(400, 'Комментарий слишком длинный.');
    if (
      hardware &&
      (!input.city ||
        input.city.length > 120 ||
        input.address.length < 3 ||
        input.address.length > 240)
    )
      fail(400, 'Укажите город и адрес доставки аппаратуры.');
    const previous = own(db.orders, requestId);
    if (previous) {
      if (
        (previous.login || '') !== owner ||
        JSON.stringify(previous.input) !== JSON.stringify(input)
      )
        fail(409, 'Этот номер заказа уже использован.');
      return res.json(previous.receipt);
    }
    const receipt = { id: token(8).toUpperCase(), ...price };
    db.orders[requestId] = {
      receipt,
      input,
      lines,
      login: owner,
      createdAt: new Date().toISOString(),
    };
    save();
    res.status(201).json(receipt);
  });
  function offers() {
    return catalog.flatMap((p) => {
      const drop = own(db.priceDrops, p.id);
      if (drop)
        return [
          {
            ...drop,
            kind: 'offer',
            title: 'Цена снизилась: ' + p.title,
            productId: p.id,
            price: p.price,
          },
        ];
      const oldPrice =
        p.items?.reduce((sum, id) => sum + (products.get(id)?.price || 0), 0) ||
        0;
      return oldPrice > p.price
        ? [
            {
              id: 'bundle:' + p.id + ':' + oldPrice + ':' + p.price,
              kind: 'bundle',
              title: 'Экономия на комплекте: ' + p.title,
              productId: p.id,
              price: p.price,
              oldPrice,
            },
          ]
        : [];
    });
  }
  function accountView(key) {
    const user = own(db.accounts, key);
    if (!user) return { profile: null };
    const orders = Object.values(db.orders)
      .filter((x) => x.login === key)
      .map((x) => ({ ...x.receipt, date: x.createdAt, items: x.lines }))
      .sort((a, b) => b.date.localeCompare(a.date));
    const notifications = orders.map((o) => ({
      id: 'order:' + o.id,
      kind: 'order',
      title: 'Заказ № ' + o.id + ' оформлен',
      orderId: o.id,
      date: o.date,
    }));
    if (!user.hideOffers) notifications.push(...offers());
    return {
      profile: user.profile,
      orders,
      notifications: notifications.map((n) => ({
        ...n,
        read: !!own(user.readNotifications || {}, n.id),
      })),
      offersEnabled: !user.hideOffers,
    };
  }
  api.get('/account', (req, res) => res.json(accountView(login(req))));
  api.post('/account/notifications/read', (req, res) => {
    const key = login(req),
      user = own(db.accounts, key);
    if (!user) fail(401, 'Войдите в личный кабинет.');
    const list = accountView(key).notifications.filter(
      (n) => req.body.id === 'all' || n.id === req.body.id,
    );
    if (!list.length && req.body.id !== 'all')
      fail(404, 'Уведомление не найдено.');
    user.readNotifications ||= {};
    for (const n of list) user.readNotifications[n.id] = true;
    save();
    res.json(accountView(key));
  });
  api.post('/account/preferences', (req, res) => {
    const key = login(req),
      user = own(db.accounts, key);
    if (!user) fail(401, 'Войдите в личный кабинет.');
    if (typeof req.body.offersEnabled !== 'boolean')
      fail(400, 'Выберите настройку уведомлений.');
    user.hideOffers = !req.body.offersEnabled;
    save();
    res.json(accountView(key));
  });
  function collections(key) {
    const value = own(db.collections, key);
    return {
      favorites: (value?.favorites || []).filter((id) => products.has(id)),
      comparison: (value?.comparison || [])
        .filter((id) => products.has(id))
        .slice(0, 3),
    };
  }
  api.get('/collections', (req, res) =>
    res.json(collections(visitor(req, res, 'freq_collections'))),
  );
  api.post('/collections', (req, res) => {
    const key = visitor(req, res, 'freq_collections');
    const current = collections(key);
    const { list, action, id, ids } = req.body;
    if (!['favorites', 'comparison'].includes(list))
      fail(400, 'Неизвестный список.');
    const saved = current[list] || [];
    if (action === 'clear') current[list] = [];
    else if (action === 'add' && products.has(id)) {
      if (!saved.includes(id)) {
        if (list === 'comparison' && saved.length >= 3)
          fail(409, 'Можно сравнить не больше трёх товаров.');
        current[list] = [...saved, id];
      }
    } else if (action === 'remove' && products.has(id))
      current[list] = saved.filter((x) => x !== id);
    else if (
      action === 'import' &&
      list === 'favorites' &&
      Array.isArray(ids) &&
      ids.length <= catalog.length
    )
      current[list] = [
        ...new Set([...saved, ...ids.filter((x) => products.has(x))]),
      ];
    else fail(400, 'Проверьте действие и товар.');
    db.collections[key] = current;
    save();
    res.json(current);
  });

  const greeting =
    'Здравствуйте! Я автоматический консультант FREQ. Помогу подобрать оборудование, найти скидки или разобраться с оформлением.';
  const contacts = {
    label: 'Связаться с магазином',
    url: 'contacts.html#feedback-title',
  };
  function answer(question) {
    const q = question.toLowerCase().replaceAll('ё', 'е');
    const offerLinks = (p) => ({
      label: p.title + ' · ' + rubles(p.price),
      url: 'product.html?id=' + p.id,
    });
    if (/скид|акци|выгод/.test(q) && !/промокод/.test(q))
      return {
        text: 'Вот предложения каталога. Уведомления о скидках можно включить в личном кабинете.',
        links: offers()
          .slice(0, 3)
          .map((n) => offerLinks(products.get(n.productId))),
      };
    if (/промокод/.test(q))
      return {
        text: 'FREQ10 — 10% на весь заказ, PLUGIN15 — 15% на цифровые товары, GEAR5 — 5% на аппаратуру.',
        links: [{ label: 'Оформление заказа', url: 'order.html' }],
      };
    if (/адрес|оператор|телефон|достав|гаранти|возврат|оплат|контакт/.test(q))
      return {
        text: 'Информацию о доставке, оплате и гарантии уточните у магазина. Чат отвечает автоматически.',
        links: [contacts],
      };
    if (/корзин|оформ|статус зак/.test(q))
      return {
        text: 'Добавьте товары в корзину, затем заполните форму заказа. Адрес нужен только для аппаратуры.',
        links: [{ label: 'Оформление заказа', url: 'order.html' }],
      };
    if (/midi|подключ|аудиоинтерфейс/.test(q))
      return {
        text: 'Для записи звука подключите аудиовыход синтезатора к линейному входу интерфейса. MIDI передаёт команды и ноты.',
        links: [],
      };
    if (/fl studio|фл студ|vst|совмест|установ/.test(q))
      return {
        text: 'Проверьте системные требования и совместимость VST3 у производителя. В FL Studio используйте Options → Manage plugins.',
        links: [],
      };
    const budget = q.match(
      /(?:до|бюджет)\s*[:—-]?\s*(\d[\d\s]*)(?:[,.](\d+))?\s*(тыс|[кk])?/,
    );
    const max = budget
      ? Number(budget[1].replace(/\s/g, '') + '.' + (budget[2] || 0)) *
        (budget[3] ? 1000 : 1)
      : Infinity;
    const normalized = (value) =>
      value
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    const words = ' ' + normalized(q) + ' ';
    const named = catalog.find((p) => {
      const title = normalized(p.title);
      const brand = normalized(p.brand || '');
      const model =
        brand && title.startsWith(brand + ' ')
          ? title.slice(brand.length + 1)
          : title;
      return (
        words.includes(' ' + title + ' ') ||
        (model.length >= 4 && words.includes(' ' + model + ' '))
      );
    });
    const brand = catalog.find(
      (p) => p.brand && q.includes(p.brand.toLowerCase()),
    )?.brand;
    if (named) return { text: named.description, links: [offerLinks(named)] };
    const category = /бандл|набор/.test(q)
      ? 'bundle'
      : /плагин|эмуляц/.test(q)
        ? 'effect'
        : /синтезатор|клавиш/.test(q) || !brand
          ? 'hardware'
          : '';
    if (budget || brand || /синтезатор|подоб|плагин|бандл|набор/.test(q)) {
      const matches = catalog
        .filter(
          (p) =>
            (!brand || p.brand === brand) &&
            (!category || p.category === category) &&
            p.price <= max,
        )
        .sort((a, b) => a.price - b.price)
        .slice(0, 3);
      return {
        text: matches.length
          ? 'Вот подходящие товары из каталога.'
          : 'По этим условиям ничего не нашлось. Уточните бюджет или тип товара.',
        links: matches.map(offerLinks),
      };
    }
    return {
      text: 'Уточните тип товара, бюджет или название модели. По другим вопросам можно обратиться в магазин.',
      links: [contacts],
    };
  }
  api.get('/support/chat', (req, res) => {
    const key = visitor(req, res, 'freq_support');
    res.json({ greeting, exchanges: db.supportChats[key] || [] });
  });
  api.post('/support/chat', (req, res) => {
    const key = visitor(req, res, 'freq_support'),
      question = text(req.body.question),
      id = req.body.id;
    if (!/^[a-f0-9]{32}$/.test(id || '') || !question || question.length > 500)
      fail(400, 'Введите вопрос длиной до 500 символов.');
    const exchanges = db.supportChats[key] || [];
    const previous = exchanges.find((x) => x.id === id);
    if (previous && previous.question !== question)
      fail(409, 'Этот запрос уже сохранён.');
    if (previous) return res.json({ greeting, exchanges });
    db.supportChats[key] = [
      ...exchanges,
      { id, question, reply: answer(question) },
    ].slice(-30);
    save();
    res.status(201).json({ greeting, exchanges: db.supportChats[key] });
  });
  api.use((_, res) => res.status(404).json({ error: 'Раздел API не найден.' }));
  api.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const code = error.status || 500;
    if (code >= 500) logError(error);
    res.status(code).json({
      error:
        code >= 500
          ? 'Не удалось сохранить данные. Попробуйте ещё раз.'
          : error.type
            ? 'Некорректные данные запроса.'
            : error.message,
    });
  });
  return api;
}
