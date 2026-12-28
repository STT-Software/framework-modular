import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { windowEndsAt } from './messaging-rules';
import { isOptOut } from './welcome-menu';

describe('WhatsApp service window and opt-outs', () => {
  it('uses an exclusive 24-hour window and fails closed for absent, invalid or future events', () => {
    const sent = new Date('2026-12-28T15:10:59.000Z');
    const end = new Date('2026-12-29T15:10:59.000Z');
    assert.deepEqual(windowEndsAt(sent, sent), end);
    assert.deepEqual(windowEndsAt(sent, new Date(end.getTime() - 1)), end);
    assert.equal(windowEndsAt(sent, end), null);
    assert.equal(windowEndsAt(sent, new Date(end.getTime() + 1)), null);
    assert.equal(windowEndsAt(end, sent), null);
    assert.equal(windowEndsAt(undefined, end), null);
    assert.equal(windowEndsAt(new Date(NaN), end), null);
  });

  it('recognizes explicit opt-outs without confusing them with closing a chat or cancelling an order', () => {
    for (const text of [' ¡BAJA! ', 'STOP', 'Hola, dame de baja', 'No quiero recibir más avisos por WhatsApp', 'No me escriban más']) {
      assert.equal(isOptOut(text), true);
    }
    for (const text of ['Cancelar mi pedido', 'Finalizar', 'No quiero darme de baja', '¿Cómo cancelo mi turno?']) {
      assert.equal(isOptOut(text), false);
    }
  });
});
