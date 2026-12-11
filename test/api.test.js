// End-to-end API tests using a temporary in-memory database.  Run: npm test
const test = require('node:test');
const assert = require('node:assert');
const { createDb } = require('../server/db');
const { createApp } = require('../server/app');

let db, server, base;

test.before(async () => {
  db = await createDb({ inMemory: true });
  server = createApp(db).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://localhost:${server.address().port}`;
});

test.after(async () => {
  server.close();
  await db.close();
});

// A tiny "browser": remembers its own cookie between requests.
function client() {
  let cookie = '';
  return async (method, path, body, headers = { 'x-requested-with': 'todo-app' }) => {
    const res = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: { 'content-type': 'application/json', cookie, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
}

const alice = client();
const bob = client();
const creds = { email: 'alice@example.com', password: 'password123' };
let listId, itemId;

test('signed-out visitors are blocked', async () => {
  const anon = client();
  const page = await anon('GET', '/');
  assert.equal(page.status, 302);
  assert.equal(page.headers.get('location'), '/login');
  assert.equal((await anon('GET', '/api/lists')).status, 401);
  assert.equal((await anon('GET', '/api/lists/1/items')).status, 401);
});

test('sign up: success, empty fields, weak password, duplicate', async () => {
  assert.equal((await alice('POST', '/api/auth/signup', {})).status, 400);
  assert.equal((await alice('POST', '/api/auth/signup', { ...creds, password: 'short' })).status, 400);
  assert.equal((await alice('POST', '/api/auth/signup', creds)).status, 201);
  const dup = await client()('POST', '/api/auth/signup', { ...creds, email: 'ALICE@example.com' });
  assert.equal(dup.status, 409);
});

test('passwords are hashed', async () => {
  const { rows } = await db.query('SELECT password_hash FROM users');
  assert.match(rows[0].password_hash, /^\$2[aby]\$12\$/);
});

test('requests without the CSRF header are refused', async () => {
  assert.equal((await alice('POST', '/api/lists', { name: 'x' }, {})).status, 403);
});

test('lists and items: create, edit, tick, untick, count', async () => {
  assert.equal((await alice('POST', '/api/lists', { name: '   ' })).status, 400);
  listId = (await alice('POST', '/api/lists', { name: 'Home' })).data.id;
  assert.equal((await alice('PATCH', `/api/lists/${listId}`, { name: 'House' })).data.name, 'House');

  itemId = (await alice('POST', `/api/lists/${listId}/items`, { text: 'Sweep' })).data.id;
  assert.equal((await alice('PATCH', `/api/items/${itemId}`, { text: 'Mop' })).data.text, 'Mop');
  assert.equal((await alice('PATCH', `/api/items/${itemId}`, { done: true })).data.done, true);
  assert.equal((await alice('GET', '/api/lists')).data[0].openCount, 0);
  assert.equal((await alice('PATCH', `/api/items/${itemId}`, { done: false })).data.done, false);
  assert.equal((await alice('GET', '/api/lists')).data[0].openCount, 1);
});

test('another user cannot read or change anything', async () => {
  await bob('POST', '/api/auth/signup', { email: 'bob@example.com', password: 'password123' });
  assert.deepEqual((await bob('GET', '/api/lists')).data, []);
  const attempts = [
    ['GET', `/api/lists/${listId}/items`],
    ['PATCH', `/api/lists/${listId}`, { name: 'hacked' }],
    ['DELETE', `/api/lists/${listId}`],
    ['POST', `/api/lists/${listId}/items`, { text: 'hacked' }],
    ['DELETE', `/api/lists/${listId}/completed`],
    ['PATCH', `/api/items/${itemId}`, { text: 'hacked' }],
    ['DELETE', `/api/items/${itemId}`],
  ];
  for (const [method, path, body] of attempts) {
    assert.equal((await bob(method, path, body)).status, 404, `${method} ${path}`);
  }
  const items = (await alice('GET', `/api/lists/${listId}/items`)).data;
  assert.deepEqual(items, [{ id: itemId, text: 'Mop', done: false }]);
});

test('same data from a second device; logout ends the session', async () => {
  const phone = client();
  assert.equal((await phone('POST', '/api/auth/login', { ...creds, password: 'wrong-pass' })).status, 401);
  assert.equal((await phone('POST', '/api/auth/login', creds)).status, 200);
  assert.equal((await phone('GET', '/api/lists')).data[0].name, 'House');
  assert.equal((await phone('POST', '/api/auth/logout')).status, 204);
  assert.equal((await phone('GET', '/api/lists')).status, 401);
});

test('expired sessions are rejected', async () => {
  await db.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
  assert.equal((await alice('GET', '/api/lists')).status, 401);
});

test('delete item and list', async () => {
  await alice('POST', '/api/auth/login', creds);
  assert.equal((await alice('DELETE', `/api/items/${itemId}`)).status, 204);
  assert.equal((await alice('DELETE', `/api/lists/${listId}`)).status, 204);
  assert.deepEqual((await alice('GET', '/api/lists')).data, []);
});
