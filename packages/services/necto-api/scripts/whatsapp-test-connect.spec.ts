import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { describe, it } from 'node:test';
import { connectTestLine, promptToken, testSettings } from './whatsapp-test-connect';

const secret = () => randomBytes(32).toString('hex');
const token = secret();
const env = {
  NODE_ENV: 'development', MONGODB_URI: 'mongodb://localhost:27017/local_test?replicaSet=rs0',
  JWT_SECRET: secret(), OTP_SECRET: secret(), NECTO_WHATSAPP_ENCRYPTION_KEY: secret(),
  WHATSAPP_APP_SECRET: secret(), WHATSAPP_VERIFY_TOKEN: secret(), WHATSAPP_GRAPH_VERSION: 'v25.0',
  WHATSAPP_TEST_BUSINESS_ID: '0123456789abcdef01234567', WHATSAPP_TEST_WABA_ID: '101',
  WHATSAPP_TEST_PHONE_NUMBER_ID: '201', WHATSAPP_TEST_RECIPIENT: '+573001234567',
};
const settings = testSettings(env, []);

describe('local WhatsApp test connection', () => {
  it('requires local settings and rejects credentials in argv without echoing them', () => {
    assert.throws(() => testSettings(env, [token]), { message: 'No command-line arguments are accepted. Use the hidden token prompt.' });
    for (const NODE_ENV of ['production', 'staging']) {
      assert.throws(() => testSettings({ ...env, NODE_ENV }, []));
    }
    for (const MONGODB_URI of [
      'mongodb+srv://localhost/db', 'mongodb://remote.example/db', 'mongodb://localhost,remote.example/db',
      'mongodb://localhost@remote.example/db', 'mongodb://localhost/db?proxyHost=remote.example',
    ]) {
      assert.throws(() => testSettings({ ...env, MONGODB_URI }, []), /loopback/);
    }
    for (const MONGODB_URI of ['mongodb://127.0.0.1/db', 'mongodb://user:pass@[::1]:27017/db?directConnection=true']) {
      assert.equal(testSettings({ ...env, NODE_ENV: undefined, MONGODB_URI }, []).uri, MONGODB_URI);
    }
    for (const key of Object.keys(env).filter(name => name.includes('WHATSAPP'))) {
      assert.throws(() => testSettings({ ...env, [key]: '' }, []), new RegExp(key));
      assert.throws(() => testSettings({ ...env, [key]: 'not valid' }, []), new RegExp(key));
    }
  });

  it('reads only from a terminal, hides pasted characters and restores terminal mode on return or cancellation', async () => {
    const output = Object.assign(new PassThrough(), { isTTY: true });
    await assert.rejects(promptToken(new PassThrough(), output), /interactive terminal/);
    for (const cancel of [false, true]) {
      const modes: boolean[] = [];
      const input = Object.assign(new PassThrough(), { isTTY: true, setRawMode: (raw: boolean) => modes.push(raw) });
      const result = promptToken(input, output);
      input.write(token + (cancel ? '\x03' : '\r'));
      if (cancel) await assert.rejects(result, /cancelled/);
      else assert.equal(await result, token);
      assert.deepEqual(modes, [true, false]);
      assert.equal(String(output.read()).includes(token), false);
    }
  });

  it('only lists numbers for the selected WABA and stores the matched line with the atomic guard', async t => {
    const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ id: '201' }] }));
    request.mock.mockImplementationOnce(async () => Response.json({
      data: [{ id: '202' }], paging: { next: 'https://another.example', cursors: { after: 'next&fields=other' } },
    }));
    const save = t.mock.fn(async () => {});
    await connectTestLine(settings, { find: async () => settings.line, save }, async () => token);
    assert.equal(request.mock.callCount(), 2);
    const endpoint = 'https://graph.facebook.com/v25.0/101/phone_numbers?fields=id';
    assert.equal(request.mock.calls[0].arguments[0], endpoint);
    assert.equal(request.mock.calls[1].arguments[0], endpoint + '&after=next%26fields%3Dother');
    for (const { arguments: [, options] } of request.mock.calls) {
      assert.equal(options?.method, 'GET');
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      assert.deepEqual(options.headers, { Authorization: `Bearer ${token}` });
      assert.equal(options.body, undefined);
    }
    assert.equal(save.mock.callCount(), 1);
    assert.deepEqual(save.mock.calls[0].arguments, [{ ...settings.line, accessToken: token }, true]);
  });

  it('does not ask for a token or contact Meta to replace a different line', async t => {
    const getToken = t.mock.fn(async () => token);
    const request = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
    const save = t.mock.fn(async () => {});
    for (const change of [{ phoneNumberId: '999' }, { wabaId: '999' }]) {
      const find = async () => ({ ...settings.line, ...change });
      await assert.rejects(connectTestLine(settings, { find, save }, getToken), /different WhatsApp line/);
    }
    assert.equal(getToken.mock.callCount(), 0);
    assert.equal(request.mock.callCount(), 0);
    assert.equal(save.mock.callCount(), 0);
  });

  it('keeps verification failures private and never stores an unverified token', async t => {
    const request = t.mock.method(globalThis, 'fetch', async () => { throw new Error(token); });
    const save = t.mock.fn(async () => {});
    const run = (value = token) => connectTestLine(settings, { find: async () => null, save }, async () => value);
    await assert.rejects(run(''), /Invalid access token/);
    assert.equal(request.mock.callCount(), 0);
    for (const response of [
      Response.json({ data: [{ id: '999' }] }), Response.json({ error: { message: token } }, { status: 403 }),
      Response.json({ data: [{ id: '201' }], error: { message: token } }),
      Response.json({ data: [{ id: '201' }] }, { status: 500 }), new Response('invalid'),
    ]) {
      request.mock.mockImplementationOnce(async () => response);
      await assert.rejects(run(), /Cannot verify the WhatsApp line/);
    }
    await assert.rejects(run(), { message: 'Cannot verify the WhatsApp line. Check the token, permissions, account and phone number ID.' });
    assert.equal(save.mock.callCount(), 0);
  });
});
