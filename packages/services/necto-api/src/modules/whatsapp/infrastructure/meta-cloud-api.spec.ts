import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import type { CloudMessage } from '../domain/cloud-api';
import { MetaCloudApi } from './meta-cloud-api';

const credentials = { businessId: 'business-1', wabaId: '101', phoneNumberId: '201', accessToken: 'test-only-token' };
const reply: CloudMessage = {
  recipient: { kind: 'bsuid', value: 'CO.EXAMPLE' },
  content: { kind: 'text', text: 'Your order is ready.', replyToMessageId: 'wamid.incoming' },
};
const menu = {
  kind: 'buttons', text: '¿En qué podemos ayudarte?', replyToMessageId: 'wamid.incoming',
  buttons: [{ id: 'menu:abc:turns', title: 'Turnos' }, { id: 'menu:abc:orders', title: 'Pedidos' }],
} satisfies CloudMessage['content'];
const receipt = { messages: [{ id: 'wamid.outgoing' }] };
const client = (version: string) => new MetaCloudApi(new ConfigService({ WHATSAPP_GRAPH_VERSION: version }));

describe('MetaCloudApi', () => {
  const api = client('v25.0');

  it('replies to a BSUID on the bound line and only returns the accepted message ID', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json({ ...receipt, contacts: [{ user_id: 'CO.EXAMPLE' }] }));
    const result = await api.send(credentials, reply, 'request-1');
    assert.deepEqual(result, { status: 'accepted', messageId: 'wamid.outgoing' });
    assert.equal(post.mock.callCount(), 1);
    const [url, request] = post.mock.calls[0].arguments;
    assert.equal(url, 'https://graph.facebook.com/v25.0/201/messages');
    assert.equal(request?.method, 'POST');
    assert.equal(request.redirect, 'error');
    assert.ok(request.signal instanceof AbortSignal);
    assert.deepEqual(request.headers, { Authorization: 'Bearer test-only-token', 'Content-Type': 'application/json' });
    assert.deepEqual(JSON.parse(String(request.body)), {
      messaging_product: 'whatsapp', recipient_type: 'individual', recipient: 'CO.EXAMPLE',
      biz_opaque_callback_data: 'request-1', type: 'text',
      context: { message_id: 'wamid.incoming' }, text: { body: 'Your order is ready.', preview_url: false },
    });
  });

  it('uses E.164 for phones and maps only positional body parameters in their original order', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const message = {
      recipient: { kind: 'phone', value: '+573001234567' },
      content: { kind: 'template', name: 'turn_created', language: 'es_CO', parameters: ['T-001', 'https://example.test/link'] },
    } satisfies CloudMessage;
    await client('v27.0').send(credentials, message, 'request-2');
    const [url, request] = post.mock.calls[0].arguments;
    assert.equal(url, 'https://graph.facebook.com/v27.0/201/messages');
    assert.deepEqual(JSON.parse(String(request?.body)), {
      messaging_product: 'whatsapp', recipient_type: 'individual', to: '+573001234567',
      biz_opaque_callback_data: 'request-2', type: 'template',
      template: {
        name: 'turn_created', language: { code: 'es_CO' },
        components: [{ type: 'body', parameters: [{ type: 'text', text: 'T-001' }, { type: 'text', text: 'https://example.test/link' }] }],
      },
    });
    await api.send(credentials, { ...message, content: { ...message.content, parameters: [] } }, 'request-3');
    const body = JSON.parse(String(post.mock.calls[1].arguments[1]?.body));
    assert.deepEqual(body.template, { name: 'turn_created', language: { code: 'es_CO' } });
  });

  it('sends interactive reply buttons in order with the inbound context and a separate callback ID', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const buttons = menu.buttons.map(button => ({ ...button, privateField: 'not-for-graph' }));
    const result = await api.send(credentials, {
      recipient: { kind: 'phone', value: '+12025550123' }, content: { ...menu, buttons },
    }, 'request-menu');
    assert.deepEqual(result, { status: 'accepted', messageId: 'wamid.outgoing' });
    assert.equal(post.mock.callCount(), 1);
    const [, request] = post.mock.calls[0].arguments;
    assert.deepEqual(JSON.parse(String(request?.body)), {
      messaging_product: 'whatsapp', recipient_type: 'individual', to: '+12025550123',
      biz_opaque_callback_data: 'request-menu', context: { message_id: 'wamid.incoming' },
      type: 'interactive', interactive: {
        type: 'button', body: { text: menu.text },
        action: { buttons: [
          { type: 'reply', reply: { id: 'menu:abc:turns', title: 'Turnos' } },
          { type: 'reply', reply: { id: 'menu:abc:orders', title: 'Pedidos' } },
        ] },
      },
    });
  });

  it('accepts one to three reply buttons and the inclusive Unicode character limits', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const last = { id: 'x'.repeat(256), title: 'Á'.repeat(20) };
    for (const buttons of [[last], [...menu.buttons, last]]) {
      const content = { ...menu, text: '🌐'.repeat(1024), buttons };
      assert.equal((await api.send(credentials, { ...reply, content }, 'request-id')).status, 'accepted');
    }
    assert.equal(post.mock.callCount(), 2);
    const body = JSON.parse(String(post.mock.calls[1].arguments[1]?.body));
    assert.equal(body.recipient, reply.recipient.value);
    assert.equal(body.to, undefined);
    assert.equal(body.interactive.action.buttons.length, 3);
    assert.deepEqual(body.interactive.action.buttons[2].reply, last);
  });

  it('rejects invalid or ambiguous menus before calling Graph, without echoing their contents', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const [first, second] = menu.buttons;
    for (const override of [
      { text: '  ' }, { text: 'x'.repeat(1025) }, { text: 'bad\0body' }, { replyToMessageId: '' }, { replyToMessageId: 'bad id' },
      { buttons: null }, { buttons: [] }, { buttons: [null] },
      { buttons: [first, second, { id: '3', title: 'Third' }, { id: '4', title: 'Fourth' }] },
      { buttons: [first, { ...second, id: first.id }] }, { buttons: [first, { ...second, title: first.title }] },
      { buttons: [{ ...first, id: '' }] }, { buttons: [{ ...first, id: 'x'.repeat(257) }] },
      { buttons: [{ ...first, id: ' padded ' }] }, { buttons: [{ ...first, id: 'unsafe\nvalue' }] },
      { buttons: [{ ...first, title: ' ' }] }, { buttons: [{ ...first, title: 'x'.repeat(21) }] },
    ]) {
      const content = { ...menu, ...override } as CloudMessage['content'];
      assert.deepEqual(await api.send(credentials, { ...reply, content }, 'request-id'),
        { status: 'failed', code: 'meta-invalid-buttons', retryable: false });
    }
    assert.equal(post.mock.callCount(), 0);
  });

  it('refuses missing or unsafe configuration before contacting Graph', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const invalid = { status: 'failed', code: 'meta-not-configured', retryable: false };
    for (const version of ['', 'latest', '25.0', 'v25.0/..', 'v25.0?token=value']) {
      assert.deepEqual(await client(version).send(credentials, reply, 'id'), invalid);
    }
    for (const change of [{ phoneNumberId: '1/../2' }, { accessToken: '' }, { accessToken: 'a\r\nb' }]) {
      assert.deepEqual(await api.send({ ...credentials, ...change }, reply, 'id'), invalid);
    }
    assert.equal(post.mock.callCount(), 0);
  });

  it('only flags explicit temporary rejections for retry and discards error details', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json(receipt));
    const cases = [[400, 131047, false], [401, 190, false], [400, 131048, false], [400, 131056, true], [429, 130429, true]] as const;
    for (const [status, code, retryable] of cases) {
      post.mock.mockImplementationOnce(async () => Response.json({ error: { code, message: credentials.accessToken } }, { status }));
      assert.deepEqual(await api.send(credentials, reply, 'id'), { status: 'failed', code: `meta-${code}`, retryable });
    }
    assert.equal(post.mock.callCount(), cases.length);
  });

  it('never retries or exposes an ambiguous outcome, even with a transient code or a malformed receipt', async t => {
    const post = t.mock.method(globalThis, 'fetch', async () => { throw new Error(credentials.accessToken); });
    const temporary = { error: { code: 130429 } };
    const responses = [
      Response.json(temporary, { status: 503 }), Response.json(temporary, { status: 408 }),
      Response.json(temporary), Response.json({ ...receipt, ...temporary }, { status: 400 }),
      Response.json({ error: { code: credentials.accessToken } }, { status: 429 }),
      Response.json({ messages: [] }), Response.json({ messages: [{ id: credentials.accessToken }] }),
      new Response('invalid JSON'), new Response(null, { status: 204 }),
    ];
    const uncertain = { status: 'uncertain', code: 'meta-unconfirmed' };
    for (const response of responses) {
      post.mock.mockImplementationOnce(async () => response);
      assert.deepEqual(await api.send(credentials, reply, 'id'), uncertain);
    }
    assert.deepEqual(await api.send(credentials, reply, 'id'), uncertain);
    assert.equal(post.mock.callCount(), responses.length + 1);
  });

  it('bounds the entire request and treats a timeout as uncertain', async t => {
    const timeout = t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort());
    const post = t.mock.method(globalThis, 'fetch', async () => { throw new Error('aborted'); });
    assert.deepEqual(await api.send(credentials, reply, 'id'), { status: 'uncertain', code: 'meta-timeout' });
    assert.deepEqual(timeout.mock.calls[0].arguments, [10_000]);
    assert.equal(post.mock.callCount(), 1);
    assert.equal(post.mock.calls[0].arguments[1]?.signal?.aborted, true);
  });
});
