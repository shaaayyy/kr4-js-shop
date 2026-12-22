import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { createAPI, priceOrder } from './api.js';

const plugin = { productId: 'cla-2a', quantity: 1 };
const gear = { productId: 'korg-minilogue-xd', quantity: 1 };

test('discounts only apply to eligible positions and reject unknown codes', () => {
  const mixed = [plugin, gear];
  assert.equal(
    priceOrder({ items: mixed, promoCode: 'PLUGIN15' }).discount,
    674,
  );
  assert.equal(priceOrder({ items: mixed, promoCode: 'GEAR5' }).discount, 4350);
  assert.equal(priceOrder({ items: mixed, promoCode: 'FREQ10' }).total, 82332);
  assert.throws(
    () => priceOrder({ items: [plugin], promoCode: 'GEAR5' }),
    /аппаратуру/,
  );
  assert.throws(() => priceOrder({ items: [plugin, plugin] }), /товары/);
});

test('API isolates accounts and persists collection, chat, discounted order and read state', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'freq-react-'));
  const path = join(dir, 'store.json');
  let server;
  try {
    async function boot() {
      const app = express();
      app.use('/api', createAPI(path));
      server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      return 'http://127.0.0.1:' + server.address().port + '/api/';
    }
    let base = await boot();
    async function call(route, body, cookie, status = 200) {
      const response = await fetch(base + route, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      return {
        data,
        cookie: response.headers.get('set-cookie')?.split(';')[0],
      };
    }
    const credentials = {
      login: 'Test User',
      email: 'test@example.test',
      password: 'test-password',
    };
    const { cookie } = await call('register', credentials, null, 201);
    await call(
      'collections',
      { list: 'favorites', action: 'add', id: plugin.productId },
      cookie,
    );
    assert.deepEqual((await call('collections')).data.favorites, []);
    const id = '1'.repeat(32);
    await call(
      'support/chat',
      { id, question: 'Синтезатор до 60 тысяч' },
      cookie,
      201,
    );
    assert.equal(
      (
        await call(
          'support/chat',
          { id, question: 'Синтезатор до 60 тысяч' },
          cookie,
        )
      ).data.exchanges.length,
      1,
    );
    const order = {
      requestId: '01234567-89ab-4cde-8123-456789abcdef',
      name: 'Test User',
      email: credentials.email,
      items: [plugin],
      promoCode: 'PLUGIN15',
    };
    await call('orders', { ...order, items: [gear] }, cookie, 400);
    const { data: receipt } = await call('orders', order, cookie, 201);
    assert.equal(receipt.total, 3816);
    assert.equal((await call('orders', order, cookie)).data.id, receipt.id);
    await call(
      'account/notifications/read',
      { id: 'order:' + receipt.id },
      cookie,
    );
    await new Promise((resolve) => server.close(resolve));
    base = await boot();
    const { cookie: newSession } = await call('login', credentials);
    assert.deepEqual(
      (await call('collections', undefined, newSession)).data.favorites,
      [plugin.productId],
    );
    assert.equal(
      (await call('support/chat', undefined, newSession)).data.exchanges.length,
      1,
    );
    const { data: account } = await call('account', undefined, newSession);
    assert.equal(account.orders[0].discount, 674);
    assert.equal(
      account.notifications.find((n) => n.orderId === receipt.id).read,
      true,
    );
  } finally {
    if (server?.listening)
      await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true });
  }
});

test('a failed store write does not leave a phantom order or prevent retry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'freq-react-write-'));
  const path = join(dir, 'store.json');
  const app = express();
  app.use('/api', createAPI(path, { logError: () => {} }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const temporaryFile = path + '.tmp';
    const url = 'http://127.0.0.1:' + server.address().port + '/api/orders';
    const order = {
      requestId: '01234567-89ab-4cde-8123-456789abcdef',
      name: 'Test User',
      email: 'test@example.test',
      items: [plugin],
    };
    const submit = () =>
      fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(order),
      });
    await mkdir(temporaryFile);
    const failed = await submit();
    assert.equal(failed.status, 500);
    await failed.json();
    await rm(temporaryFile, { recursive: true });
    const retried = await submit();
    assert.equal(retried.status, 201);
    assert.ok((await retried.json()).id);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true });
  }
});
