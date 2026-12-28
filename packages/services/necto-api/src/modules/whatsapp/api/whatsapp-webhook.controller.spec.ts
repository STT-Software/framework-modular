import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, beforeEach, describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { Body, Controller, type INestApplication, Module, Post, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { registerHttpBodyParsers } from '../../../http-body-parsers';
import { DomainError } from '../../../platform/errors/domain-error';
import { ErrorsModule } from '../../../platform/errors/errors.module';
import { RateLimitModule } from '../../../platform/security/rate-limit.module';
import { WhatsAppInboxService } from '../application/whatsapp-inbox.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';

const settings = { WHATSAPP_APP_SECRET: 'test-app-secret', WHATSAPP_VERIFY_TOKEN: 'test-verify-token' };
const query = 'hub.mode=subscribe&hub.verify_token=test-verify-token&hub.challenge=001234';
const body = '{ "text": "¡Hola!", "n": 1 }\n';
const received: unknown[] = [];
let config: Record<string, string>;
let failure: Error | undefined;
let app: INestApplication;
let baseUrl: string;

class InvalidPayload extends DomainError {
  readonly kind = 'invalid';
}

@Controller()
class ParserProbeController {
  @Post(['other', 'pedidos/businesses/:businessId/catalog'])
  inspect(@Body() data: { text: string }) {
    return { length: data.text.length };
  }
}

@Module({
  imports: [RateLimitModule, ErrorsModule],
  controllers: [WhatsAppWebhookController, ParserProbeController],
  providers: [
    { provide: ConfigService, useValue: { get: (name: string) => config[name] } },
    { provide: WhatsAppInboxService, useValue: {
      async receive(payload: unknown) {
        received.push(payload);
        if (failure) throw failure;
      },
    } },
  ],
})
class WebhookTestModule {}

function sign(data: string | Buffer): string {
  return 'sha256=' + createHmac('sha256', settings.WHATSAPP_APP_SECRET).update(data).digest('hex');
}

function post(data: string | Buffer, signature: string | null = sign(data), headers: Record<string, string> = {}) {
  return fetch(baseUrl + '/webhooks/whatsapp', {
    method: 'POST', body: data,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(signature === null ? {} : { 'x-hub-signature-256': signature }),
      ...headers,
    },
  });
}

describe('WhatsApp webhook over HTTP', () => {
  before(async () => {
    app = await NestFactory.create(WebhookTestModule, new ExpressAdapter(), { logger: false, abortOnError: false });
    registerHttpBodyParsers(app);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  beforeEach(() => {
    config = { ...settings };
    failure = undefined;
    received.length = 0;
  });

  after(async () => { await app?.close(); });

  it('returns the exact challenge as plain text only for a verified subscription', async () => {
    const result = await fetch(baseUrl + '/webhooks/whatsapp?' + query);
    assert.equal(result.status, 200);
    assert.match(result.headers.get('content-type') ?? '', /^text\/plain/);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(result.headers.get('x-ratelimit-limit'), '100');
    assert.equal(await result.text(), '001234');
    for (const invalid of [
      query.replace('subscribe', 'other'), query.replace('test-verify-token', 'wrong'),
      query + '&hub.verify_token=test-verify-token',
    ]) {
      const rejected = await fetch(baseUrl + '/webhooks/whatsapp?' + invalid);
      assert.equal(rejected.status, 403);
      assert.doesNotMatch(await rejected.text(), /001234|test-verify-token/);
    }
    for (const invalid of [query.replace('001234', ''), query + '&hub.challenge=2']) {
      assert.equal((await fetch(baseUrl + '/webhooks/whatsapp?' + invalid)).status, 400);
    }
  });

  it('uses the verification token only for GET and refuses receipt without an app secret', async () => {
    config = {};
    assert.equal((await fetch(baseUrl + '/webhooks/whatsapp?' + query)).status, 503);
    config = { WHATSAPP_VERIFY_TOKEN: settings.WHATSAPP_VERIFY_TOKEN };
    assert.equal((await fetch(baseUrl + '/webhooks/whatsapp?' + query)).status, 200);
    assert.equal((await post(body)).status, 503);
    assert.deepEqual(received, []);
  });

  it('authenticates the original UTF-8 bytes before parsing and responds with an empty 200', async () => {
    const result = await post(body);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('x-ratelimit-limit'), '600');
    assert.equal(await result.text(), '');
    assert.deepEqual(received, [{ text: '¡Hola!', n: 1 }]);
  });

  it('rejects missing, malformed, wrong or replayed signatures over an altered body', async () => {
    for (const signature of [null, 'sha256=abc', 'sha256=' + '0'.repeat(64), sign(body) + 'zz', sign(body.trim())]) {
      assert.equal((await post(body, signature)).status, 403);
    }
    assert.equal((await post(body.replace('1', '2'), sign(body))).status, 403);
    assert.equal((await post('{broken', sign(body))).status, 403);
    assert.deepEqual(received, []);
  });

  it('rejects invalid signed JSON and invalid UTF-8 without reflecting the payload', async () => {
    for (const data of ['{"private":not-json}', Buffer.from([0x22, 0xff, 0x22])]) {
      const result = await post(data);
      assert.equal(result.status, 400);
      assert.doesNotMatch(await result.text(), /private|not-json/);
    }
    assert.deepEqual(received, []);
  });

  it('rejects compressed, non-JSON and oversized bodies before the inbox', async () => {
    assert.equal((await post(gzipSync(body), sign(body), { 'content-encoding': 'gzip' })).status, 415);
    assert.equal((await post(body, sign(body), { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await post(body + ' '.repeat(3 * 1024 * 1024))).status, 413);
    assert.deepEqual(received, []);
  });

  it('distinguishes invalid events from failed persistence without disclosing internal errors', async () => {
    for (const error of [new InvalidPayload('private event'), new Error('private database error')]) {
      failure = error;
      const result = await post(body);
      assert.equal(result.status, error instanceof InvalidPayload ? 400 : 503);
      assert.doesNotMatch(await result.text(), /private|test-app-secret|test-verify-token/);
    }
  });

  it('preserves normal and large catalog JSON parsing and keeps the webhook limit local', async () => {
    const data = JSON.stringify({ text: 'x'.repeat(120_000) });
    const options = { method: 'POST', headers: { 'content-type': 'application/json' }, body: data };
    assert.equal((await post(data)).status, 200);
    assert.equal((await fetch(baseUrl + '/other', options)).status, 413);
    const catalog = await fetch(baseUrl + '/pedidos/businesses/shop/catalog', options);
    assert.equal(catalog.status, 201);
    assert.deepEqual(await catalog.json(), { length: 120_000 });
    const normal = await fetch(baseUrl + '/other', { ...options, body });
    assert.equal(normal.status, 201);
    assert.deepEqual(await normal.json(), { length: 6 });
  });
});
