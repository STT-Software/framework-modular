import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import type { TemplateEvent } from '../domain/approved-template';
import { MetaApprovedTemplateDirectory } from './meta-approved-template';

const credentials = { businessId: 'shop', wabaId: '101', phoneNumberId: '201', accessToken: 'test-only' };
const template = {
  id: '880', name: 'turno_creado', language: 'es_CO', status: 'APPROVED', category: 'UTILITY',
  parameter_format: 'POSITIONAL', components: [{ type: 'BODY', text: 'Turno {{1}}. Consulta aquí {{2}}.' }],
};
const data = [template];
const client = (version: string) =>
  new MetaApprovedTemplateDirectory(new ConfigService({ WHATSAPP_GRAPH_VERSION: version }));
const directory = client('v25.0');

describe('MetaApprovedTemplateDirectory', () => {
  it('reads only the supplied WABA on each lookup and does not reuse an approval after a change', async t => {
    const get = t.mock.method(globalThis, 'fetch', async () => Response.json({ data }));
    const selected = { id: template.id, name: template.name, language: template.language };
    assert.deepEqual(await directory.approved(credentials, 'turn-created'), selected);
    get.mock.mockImplementationOnce(async () => Response.json({ data: [{ ...template, status: 'PAUSED' }] }));
    assert.equal(await directory.approved(credentials, 'turn-created'), null);
    await directory.approved({ ...credentials, wabaId: '102' }, 'order-ready');
    assert.equal(get.mock.callCount(), 3);
    for (const [index, call] of get.mock.calls.entries()) {
      const [input, options] = call.arguments;
      const url = new URL(String(input));
      assert.equal(url.origin, 'https://graph.facebook.com');
      assert.equal(url.pathname, '/v25.0/' + (index === 2 ? '102' : '101') + '/message_templates');
      assert.equal(url.searchParams.get('name'), index === 2 ? 'pedido_listo' : 'turno_creado');
      assert.equal(url.searchParams.get('language'), '["es","es_CO"]');
      assert.equal(url.searchParams.get('fields'), 'id,name,language,status,category,parameter_format,components');
      assert.equal(url.searchParams.get('limit'), '10');
      assert.equal(url.href.includes(credentials.accessToken), false);
      assert.equal(options?.method, 'GET');
      assert.equal(options.body, undefined);
      assert.equal(options.cache, 'no-store');
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      assert.deepEqual(options.headers, { Authorization: 'Bearer test-only' });
    }
  });

  it('refuses an unsafe path, missing credentials or an unsupported event before making a request', async t => {
    const get = t.mock.method(globalThis, 'fetch', async () => Response.json({ data }));
    for (const version of ['', 'latest', '25.0', 'v25.0/../', 'v25.0?url=example.test']) {
      assert.equal(await client(version).approved(credentials, 'turn-created'), null);
    }
    for (const change of [{ wabaId: '' }, { wabaId: '1/../2' }, { accessToken: '' }, { accessToken: 'x\ny' }]) {
      assert.equal(await directory.approved({ ...credentials, ...change }, 'turn-created'), null);
    }
    for (const event of ['reply', '__proto__', 'constructor']) {
      assert.equal(await directory.approved(credentials, event as TemplateEvent), null);
    }
    assert.equal(get.mock.callCount(), 0);
  });

  it('never follows pagination or authorizes on oversized, incomplete or failed responses', async t => {
    const get = t.mock.method(globalThis, 'fetch', async () => { throw new Error(credentials.accessToken); });
    const responses = [
      Response.json({ data }, { status: 401 }), Response.json({ data }, { status: 429 }),
      Response.json({ data }, { status: 503 }), Response.json({ data }, { status: 206 }),
      Response.json({ data, error: { message: credentials.accessToken } }),
      Response.json({ data, paging: { next: 'https://example.test/private' } }),
      Response.json({ data: [...data, ...Array(10).fill(null)] }),
      Response.json({ data }, { headers: { 'content-length': '80000' } }),
      Response.json({ data, extra: 'x'.repeat(65536) }),
      Response.json({ data: [] }), Response.json({}), Response.json(null), new Response('bad JSON'),
    ];
    for (const response of responses) {
      get.mock.mockImplementationOnce(async () => response);
      assert.equal(await directory.approved(credentials, 'turn-created'), null);
    }
    assert.equal(await directory.approved(credentials, 'turn-created'), null);
    assert.equal(get.mock.callCount(), responses.length + 1);
  });

  it('bounds the GET with a timeout and never retries a failed lookup', async t => {
    const timeout = t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort());
    const get = t.mock.method(globalThis, 'fetch', async () => { throw new Error('aborted'); });
    assert.equal(await directory.approved(credentials, 'turn-created'), null);
    assert.deepEqual(timeout.mock.calls[0].arguments, [5_000]);
    assert.equal(get.mock.calls[0].arguments[1]?.signal?.aborted, true);
    assert.equal(get.mock.callCount(), 1);
  });
});
