import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { validateEnv } from '../../../platform/config/env.validation';
import { SetupBusinessNotFoundError } from '../domain/errors';
import { WhatsAppDemoConflict, WhatsAppDemoDisabled, type WhatsAppDemo, type WhatsAppDemoInput } from '../domain/whatsapp-demo';
import { WhatsAppDemoRepository } from '../domain/whatsapp-demo.repository';
import { aProfile, BOSS_EMAIL, BUSINESS_ID, OTHER_BUSINESS_ID, setupBusinessSetup } from '../fakes.spec';
import { WhatsAppDemoService } from './whatsapp-demo.service';

class InMemoryDemos extends WhatsAppDemoRepository {
  readonly items = new Map<string, WhatsAppDemo>();

  async find(id: string) {
    return structuredClone(this.items.get(id) ?? null);
  }

  async save(id: string, expectedVersion: number, next: WhatsAppDemo) {
    if ((this.items.get(id)?.version ?? 0) !== expectedVersion) throw new WhatsAppDemoConflict();
    this.items.set(id, structuredClone(next));
  }
}

function fixture() {
  const { clock, profiles } = setupBusinessSetup();
  const repository = new InMemoryDemos();
  const open = (environment = 'development', flag = '') =>
    new WhatsAppDemoService(profiles, repository, clock, new ConfigService({ NODE_ENV: environment, NECTO_WHATSAPP_DEMO: flag }));
  const service = open();
  const get = () => service.get(BOSS_EMAIL, BUSINESS_ID);
  const change = (input: WhatsAppDemoInput) => service.change(BOSS_EMAIL, BUSINESS_ID, input);
  return { get, change, open, profiles, repository, clock };
}

describe('WhatsApp integration demo for one business', () => {
  it('starts without a setup, a line or a write, and includes only the current modules', async () => {
    const { get, profiles, repository } = fixture();
    const initial = await get();
    assert.deepEqual(initial.events.map(event => [event.id, event.templateName, event.enabled]), [
      ['turn-created', 'turno_creado', false], ['turn-called', 'turno_llamado', false],
      ['order-confirmed', 'pedido_confirmado', false], ['order-ready', 'pedido_listo', false],
    ]);
    assert.ok(initial.events.every(event => event.text.includes('{{negocio}}') && event.text.includes('{{codigo}}')));
    assert.deepEqual({ ...initial, events: [] }, {
      businessId: BUSINESS_ID, businessName: 'Café Central', mode: 'demo', demoAvailable: true,
      status: 'disconnected', version: 0, line: null, lastCheckedAt: null, events: [], history: [],
    });
    profiles.add(aProfile({ modules: [] }), BOSS_EMAIL);
    assert.deepEqual((await get()).events, []);
    assert.equal(repository.items.size, 0);
  });

  it('never copies a contact or recipient, and follows the name of the business across sessions', async () => {
    const { get, change, open, clock, profiles, repository } = fixture();
    const first = await change({ version: 0, action: 'connect' });
    assert.equal(first.status, 'demo-connected');
    assert.deepEqual(first.line, { phone: '+1 202 555 0147', displayName: 'Café Central' });
    assert.equal(first.lastCheckedAt, clock.now().toISOString());
    assert.deepEqual(first.history, [{ action: 'connect', at: first.lastCheckedAt }]);
    assert.equal(first.version, 1);
    assert.deepEqual(await open().get(BOSS_EMAIL, BUSINESS_ID), first);
    profiles.add(aProfile({ name: 'Casa Sur' }), BOSS_EMAIL);
    assert.equal((await get()).line?.displayName, 'Casa Sur');
    assert.doesNotMatch(JSON.stringify(first), /573001234567|@cafecentral/);
    assert.doesNotMatch(JSON.stringify(repository.items.get(BUSINESS_ID)), /phone|Café Central|Casa Sur|@cafecentral|573001234567/);
    clock.advance(1500);
    const checked = await change({ version: 1, action: 'check' });
    assert.equal(checked.lastCheckedAt, clock.now().toISOString());
    const tested = await change({ version: 2, action: 'test', eventId: 'turn-created' });
    assert.deepEqual(tested.history[0], { action: 'test', eventId: 'turn-created', at: clock.now().toISOString() });
    assert.equal(tested.version, 3);
    assert.equal(tested.events[0].enabled, false);
  });

  it('stores one trimmed template per event, including offline, and preserves preferences on disconnect', async () => {
    const { change, repository } = fixture();
    const saved = await change({ version: 0, action: 'save-event', eventId: 'turn-called', enabled: true, text: '  {{codigo}}  ' });
    assert.equal(saved.events[1].text, '{{codigo}}');
    assert.equal(saved.line, null);
    const updated = await change({ version: 1, action: 'save-event', eventId: 'turn-called', enabled: true, text: 'Te esperamos' });
    assert.equal(repository.items.get(BUSINESS_ID)?.preferences.length, 1);
    assert.deepEqual(updated.events[1], { id: 'turn-called', templateName: 'turno_llamado', text: 'Te esperamos', enabled: true });
    assert.ok(!JSON.stringify(updated.history).includes('Te esperamos'));
    const connected = await change({ version: 2, action: 'connect' });
    const offline = await change({ version: 3, action: 'disconnect' });
    assert.equal(offline.status, 'disconnected');
    assert.equal(offline.line, null);
    assert.equal(offline.lastCheckedAt, connected.lastCheckedAt);
    assert.deepEqual(offline.events, updated.events);
    assert.equal((await change({ version: 4, action: 'reconnect' })).status, 'demo-connected');
    assert.equal((await change({ version: 5, action: 'reconnect' })).version, 6);
  });

  it('rejects stale writes and invalid state transitions without recording them', async () => {
    const { change, get, repository } = fixture();
    for (const action of ['reconnect', 'disconnect', 'check'] as const) {
      await assert.rejects(change({ version: 0, action }), WhatsAppDemoConflict);
    }
    await assert.rejects(change({ version: 0, action: 'test', eventId: 'order-ready' }), WhatsAppDemoConflict);
    assert.equal(repository.items.size, 0);
    const connected = await change({ version: 0, action: 'connect' });
    await assert.rejects(change({ version: 1, action: 'connect' }), WhatsAppDemoConflict);
    await assert.rejects(change({ version: 0, action: 'disconnect' }), WhatsAppDemoConflict);
    assert.deepEqual(await get(), connected);
  });

  it('rejects extra or missing action fields, unrecognized placeholders and invalid lengths', async () => {
    const { change, repository } = fixture();
    const save = { version: 0, action: 'save-event', eventId: 'turn-called', enabled: false, text: 'Hola' } as const;
    const invalid: WhatsAppDemoInput[] = [
      { ...save, enabled: undefined }, { ...save, eventId: undefined }, { ...save, text: undefined },
      { version: 0, action: 'test' }, { version: 0, action: 'test', eventId: 'turn-called', text: 'Hola' },
      { version: 0, action: 'connect', eventId: 'turn-called' }, { version: 0, action: 'connect', enabled: false },
      ...[' ', 'x'.repeat(501), '{{cliente}}', '{{codigo}}}', '{negocio}', '{{ codigo }}'].map(text => ({ ...save, text })),
    ];
    for (const input of invalid) await assert.rejects(change(input), { kind: 'invalid' });
    assert.equal(repository.items.size, 0);
    const saved = await change({ ...save, text: 'x'.repeat(500) });
    assert.equal(saved.events[1].text.length, 500);
  });

  it('filters preferences and activity after removal of a module and restores them on reassignment', async () => {
    const { get, change, profiles } = fixture();
    const save = { version: 0, action: 'save-event', eventId: 'order-ready', enabled: true, text: 'Listo' } as const;
    await change(save);
    await change({ version: 1, action: 'connect' });
    profiles.add(aProfile({ modules: ['turnos'] }), BOSS_EMAIL);
    const onlyTurns = await get();
    assert.deepEqual(onlyTurns.events.map(event => event.id), ['turn-created', 'turn-called']);
    assert.deepEqual(onlyTurns.history.map(item => item.action), ['connect']);
    await assert.rejects(change({ ...save, version: 2 }), { kind: 'invalid' });
    await assert.rejects(change({ version: 2, action: 'test', eventId: 'order-ready' }), { kind: 'invalid' });
    await change({ version: 2, action: 'save-event', eventId: 'turn-created', enabled: false, text: 'Turno' });
    profiles.add(aProfile({ modules: ['pedidos'] }), BOSS_EMAIL);
    const onlyOrders = await get();
    assert.equal(onlyOrders.events[1].text, 'Listo');
    assert.deepEqual(onlyOrders.history.map(item => item.action), ['connect', 'save-event']);
  });

  it('checks the current administrator and active business on each read and write, including after access changes', async () => {
    const { get, change, open, profiles, repository } = fixture();
    const connect = { version: 0, action: 'connect' } as const;
    await assert.rejects(open().get(BOSS_EMAIL, OTHER_BUSINESS_ID), SetupBusinessNotFoundError);
    await assert.rejects(open().change(BOSS_EMAIL, OTHER_BUSINESS_ID, connect), SetupBusinessNotFoundError);
    await assert.rejects(open().change('operator@example.com', BUSINESS_ID, connect), SetupBusinessNotFoundError);
    await change(connect);
    profiles.add(aProfile({ id: OTHER_BUSINESS_ID }), BOSS_EMAIL);
    assert.equal((await open().get(BOSS_EMAIL, OTHER_BUSINESS_ID)).status, 'disconnected');
    profiles.add(aProfile({ status: 'paused' }), BOSS_EMAIL);
    await assert.rejects(get(), SetupBusinessNotFoundError);
    await assert.rejects(change({ version: 1, action: 'check' }), SetupBusinessNotFoundError);
    profiles.add(aProfile(), 'new@example.com');
    await assert.rejects(get(), SetupBusinessNotFoundError);
    await assert.rejects(change({ version: 1, action: 'disconnect' }), SetupBusinessNotFoundError);
    assert.equal(repository.items.get(BUSINESS_ID)?.version, 1);
  });

  it('keeps the latest 20 local actions only, in newest-first order', async () => {
    const { get, change, clock, repository } = fixture();
    await change({ version: 0, action: 'connect' });
    for (let version = 1; version <= 25; version++) {
      clock.advance(1000);
      await change({ version, action: 'check' });
    }
    const { history } = await get();
    assert.equal(history.length, 20);
    assert.equal(history[0].at, clock.now().toISOString());
    assert.equal(history.at(-1)?.at, new Date(clock.now().getTime() - 19000).toISOString());
    assert.equal(repository.items.get(BUSINESS_ID)?.history.length, 20);
  });

  it('disables simulation and hides all saved demo details in production unless explicitly enabled', async () => {
    const { change, open } = fixture();
    await change({ version: 0, action: 'connect' });
    await change({ version: 1, action: 'save-event', eventId: 'turn-created', enabled: true, text: 'Demo privada' });
    for (const disabled of [open('production'), open('staging'), open('development', 'false')]) {
      const settings = await disabled.get(BOSS_EMAIL, BUSINESS_ID);
      assert.equal(settings.demoAvailable, false);
      assert.equal(settings.status, 'disconnected');
      assert.equal(settings.version, 0);
      assert.equal(settings.line, null);
      assert.equal(settings.lastCheckedAt, null);
      assert.deepEqual(settings.history, []);
      assert.ok(!JSON.stringify(settings).includes('Demo privada'));
      await assert.rejects(disabled.change(BOSS_EMAIL, BUSINESS_ID, { version: 0, action: 'connect' }), WhatsAppDemoDisabled);
      await assert.rejects(disabled.change(BOSS_EMAIL, BUSINESS_ID, {
        version: 0, action: 'save-event', eventId: 'turn-called', enabled: true, text: 'Hola',
      }), WhatsAppDemoDisabled);
    }
    const enabled = await open('production', 'true').get(BOSS_EMAIL, BUSINESS_ID);
    assert.equal(enabled.demoAvailable, true);
    assert.equal(enabled.version, 2);
    assert.equal(enabled.mode, 'demo');
    assert.throws(() => validateEnv({
      MONGODB_URI: 'test', JWT_SECRET: 'a'.repeat(32), OTP_SECRET: 'b'.repeat(32), NECTO_WHATSAPP_DEMO: 'yes',
    }), /NECTO_WHATSAPP_DEMO/);
  });
});
