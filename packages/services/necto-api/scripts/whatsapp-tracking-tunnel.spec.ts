import assert from 'node:assert/strict';
import { once } from 'node:events';
import { it, type TestContext } from 'node:test';
import { createTrackingServer } from './whatsapp-tracking-tunnel';

const token = 'a-_'.repeat(14) + '0';
const page = '/turnos/seguimiento';
const lookup = '/api/turnos/tracking';
const headers = { Authorization: 'Bearer ' + token, Cookie: 'session=not-for-the-backend' };

async function preview(t: TestContext, get: typeof fetch) {
  const server = createTrackingServer({ js: 'test script', css: 'test styles' }, get);
  t.after(() => { server.close(); server.closeAllConnections(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  return 'http://127.0.0.1:' + addr.port;
}

it('only serves the public tracking page, its two assets and the authenticated lookup', async t => {
  let calls = 0;
  const origin = await preview(t, async () => { calls++; return Response.json({}); });
  const doc = await fetch(origin + page);
  assert.equal(doc.status, 200);
  assert.match(doc.headers.get('content-security-policy')!, /frame-ancestors 'none'/);
  assert.equal(doc.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(doc.headers.get('cache-control'), 'no-store');
  assert.match(await doc.text(), /src="\/turnos\/seguimiento\.js"/);
  assert.equal(await (await fetch(origin + page + '.js')).text(), 'test script');
  assert.equal(await (await fetch(origin + page + '.css')).text(), 'test styles');
  for (const path of [
    '/', '/workspace', '/super/login', '/webhooks/whatsapp', '/.env', '/@vite/client',
    '/src/app/index.tsx', '/api/super-admin-auth/health', '/api/turnos/businesses',
    page + '.js.map', page + '?key=value', lookup + '/' + token, lookup + '?token=' + token,
  ]) assert.equal((await fetch(origin + path, { headers })).status, 404);
  for (const method of ['POST', 'PUT', 'OPTIONS', 'DELETE', 'HEAD']) {
    assert.equal((await fetch(origin + lookup, { headers, method })).status, 404);
  }
  for (const authorization of ['', 'Bearer ' + token + 'x', 'Bearer bad/token', 'Basic ' + token]) {
    assert.equal((await fetch(origin + lookup, { headers: { authorization } })).status, 404);
  }
  assert.equal(calls, 0);
});

it('forwards only a fixed local read and suppresses upstream headers, errors and redirects', async t => {
  const results = [
    Response.json({ businessName: 'Test', snapshot: { code: 'P-001' } }, { headers: { 'Set-Cookie': 's=private' } }),
    new Response('private', { status: 404 }), new Response('private', { status: 500 }),
    new Response('private', { status: 200 }), Response.redirect('https://example.test'),
  ];
  const requests: [string, RequestInit | undefined][] = [];
  const origin = await preview(t, async (url, init) => {
    requests.push([String(url), init]);
    const next = results.shift();
    if (!next) throw new Error('private');
    return next;
  });
  const load = () => fetch(origin + lookup, { headers });
  const response = await load();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(await response.json(), { businessName: 'Test', snapshot: { code: 'P-001' } });
  assert.equal(requests[0][0], 'http://127.0.0.1:8080/turnos/tracking/' + token);
  assert.equal(requests[0][1]?.redirect, 'error');
  assert.equal(requests[0][1]?.headers, undefined);
  for (const status of [404, 503, 503, 503, 503]) {
    const result = await load();
    assert.equal(result.status, status);
    assert.equal(await result.text(), '');
  }
});
