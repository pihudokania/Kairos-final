// Runs the real routes. Uses memory by default, or MongoDB when MONGO_URI_TEST is set.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const createApp = require('../app');
const createGemini = require('../services/gemini');

let server, base, store;
const run = Date.now();
const address = (name) => `${name}${run}@example.com`;
const data = () => ({
  v: 2, L: [], goal: 120, energy: {}, notes: {}, nudges: 0,
  free: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [17, 18]])),
  M: [{ id: 'm1', n: 'Essay', pr: 'high', due: Date.now() + 864e5, c: 0, subs: [{ id: 's1', n: 'Outline', est: 30, core: 1, done: 0, skip: 0 }] }]
});

async function call(method, path, body, token, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}
const register = async (name) => (await call('POST', '/api/auth/register', { email: address(name), password: 'correct horse' })).body.token;

before(async () => {
  store = process.env.MONGO_URI_TEST
    ? await require('../store/mongoStore').connect(process.env.MONGO_URI_TEST)
    : require('../store/memoryStore')();
  const fetchFn = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n[{"name":"Read brief","minutes":22,"optional":false},{"bad":1}]\n```' }] } }] }));
  const app = createApp({ store, ai: createGemini({ key: 'test', fetchFn }), origins: ['https://kairos.example'], production: true });
  await new Promise((ok) => { server = app.listen(0, ok); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { server.close(); await store.close(); });

test('register, sign in and sign out', async () => {
  const token = await register('Asha');
  assert.ok(token);
  assert.equal((await call('POST', '/api/auth/register', { email: address('asha').toUpperCase(), password: 'correct horse' })).status, 409);
  assert.equal((await call('POST', '/api/auth/login', { email: address('asha'), password: 'wrong password' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { email: address('nobody'), password: 'wrong password' })).status, 401);
  const login = await call('POST', '/api/auth/login', { email: address('asha'), password: 'correct horse' });
  assert.equal(login.status, 200);
  assert.equal(login.body.user.passwordHash, undefined);
  await call('POST', '/api/auth/logout', {}, login.body.token);
  assert.equal((await call('GET', '/api/auth/me', undefined, login.body.token)).status, 401);
  assert.equal((await call('GET', '/api/auth/me', undefined, token)).status, 200);
});

test('rejects weak passwords, bad emails and query objects', async () => {
  assert.equal((await call('POST', '/api/auth/register', { email: address('b'), password: 'short' })).status, 400);
  assert.equal((await call('POST', '/api/auth/register', { email: 'nope', password: 'correct horse' })).status, 400);
  assert.equal((await call('POST', '/api/auth/login', { email: { $ne: null }, password: { $ne: null } })).status, 400);
  assert.equal((await call('POST', '/api/auth/login')).status, 400);
});

test('each user only sees their own workspace', async () => {
  const [a, b] = [await register('c'), await register('d')];
  assert.equal((await call('GET', '/api/workspace')).status, 401);
  assert.deepEqual((await call('GET', '/api/workspace', undefined, a)).body, { success: true, rev: 0, data: null });
  assert.equal((await call('PUT', '/api/workspace', { rev: 0, data: data() }, a)).body.rev, 1);
  const saved = (await call('GET', '/api/workspace', undefined, a)).body;
  assert.equal(saved.data.M[0].n, 'Essay');
  assert.deepEqual(saved.data.notes, {});
  assert.equal((await call('GET', '/api/workspace', undefined, b)).body.data, null);
});

test('an old copy cannot overwrite a newer save', async () => {
  const token = await register('e');
  assert.equal((await call('PUT', '/api/workspace', { rev: 0, data: data() }, token)).status, 200);
  assert.equal((await call('PUT', '/api/workspace', { rev: 0, data: data() }, token)).status, 409);
  assert.equal((await call('PUT', '/api/workspace', { rev: 1, data: data() }, token)).body.rev, 2);
  assert.equal((await call('PUT', '/api/workspace', { rev: 1, data: data() }, token)).status, 409);
});

test('invalid data is refused and unknown fields are dropped', async () => {
  const token = await register('f');
  for (const change of [(d) => (d.M[0].id = '"><img>'), (d) => (d.M[0].due = 'soon'), (d) => (d.free[1] = [99]), (d) => (d.notes = { $where: 'x' }), (d) => delete d.goal]) {
    const d = data();
    change(d);
    assert.equal((await call('PUT', '/api/workspace', { rev: 0, data: d }, token)).status, 400);
  }
  await call('PUT', '/api/workspace', { rev: 0, data: { ...data(), admin: true } }, token);
  assert.equal((await call('GET', '/api/workspace', undefined, token)).body.data.admin, undefined);
});

test('changing the password signs out other devices', async () => {
  const old = await register('g');
  assert.equal((await call('POST', '/api/auth/password', { current: 'nope', next: 'new password 1' }, old)).status, 403);
  const changed = await call('POST', '/api/auth/password', { current: 'correct horse', next: 'new password 1' }, old);
  assert.equal(changed.status, 200);
  assert.equal((await call('GET', '/api/auth/me', undefined, old)).status, 401);
  assert.equal((await call('GET', '/api/auth/me', undefined, changed.body.token)).status, 200);
});

test('deleting an account removes its data', async () => {
  const token = await register('h');
  await call('PUT', '/api/workspace', { rev: 0, data: data() }, token);
  assert.equal((await call('POST', '/api/auth/delete-account', { password: 'wrong' }, token)).status, 403);
  assert.equal((await call('POST', '/api/auth/delete-account', { password: 'correct horse' }, token)).status, 200);
  assert.equal((await call('GET', '/api/workspace', undefined, token)).status, 401);
  assert.equal((await call('GET', '/api/workspace', undefined, await register('h'))).body.data, null);
});

test('AI steps are cleaned before they reach the browser', async () => {
  const token = await register('i');
  assert.equal((await call('POST', '/api/ai/breakdown', { name: 'Essay', hours: 3 })).status, 401);
  const res = await call('POST', '/api/ai/breakdown', { name: 'Essay', hours: 3 }, token);
  assert.deepEqual(res.body.steps, [{ name: 'Read brief', minutes: 20, optional: false }]);
  assert.equal((await call('POST', '/api/ai/breakdown', { name: '', hours: 3 }, token)).status, 400);
});

test('only the listed website may call the API from a browser', async () => {
  const from = async (origin) => (await call('GET', '/api/health', undefined, null, { Origin: origin })).headers.get('access-control-allow-origin');
  assert.equal(await from('https://kairos.example'), 'https://kairos.example');
  assert.equal(await from('https://evil.example'), null);
  assert.equal(await from('http://localhost:3000'), null);
});

test('repeated sign-in attempts are slowed down', async () => {
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await call('POST', '/api/auth/login', { email: address('target'), password: 'guess guess' })).status);
  assert.equal(codes[0], 401);
  assert.equal(codes[10], 429);
});
