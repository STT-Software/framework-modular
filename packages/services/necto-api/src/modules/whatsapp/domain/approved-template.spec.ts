import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectApprovedTemplate } from './approved-template';

const body = { type: 'BODY', text: 'Tu pedido {{1}} está listo.' };
const ready = {
  id: '123', name: 'pedido_listo', language: 'es_CO', status: 'APPROVED', category: 'UTILITY',
  parameter_format: 'POSITIONAL', components: [body],
};
const selected = { id: ready.id, name: ready.name, language: ready.language };

describe('approved utility templates', () => {
  it('matches the exact name and ordered body parameters of each notice', () => {
    for (const [event, name] of [
      ['turn-created', 'turno_creado'], ['turn-called', 'turno_llamado'],
      ['order-confirmed', 'pedido_confirmado'], ['order-ready', 'pedido_listo'],
    ] as const) {
      const text = event === 'turn-created' ? 'Turno {{1}}. Consulta aquí {{2}}.' : 'Código {{1}}.';
      const template = { ...ready, name, components: [{ type: 'BODY', text, example: { body_text: [['private']] } }] };
      assert.deepEqual(selectApprovedTemplate(event, [template]), { ...selected, name });
      assert.equal(selectApprovedTemplate(event, [{ ...template, name: name + '_other' }]), null);
    }
  });

  it('prefers es independently of ordering, allows implicit positional format and rejects duplicate translations', () => {
    const generic = { ...ready, id: '456', language: 'es', parameter_format: undefined };
    for (const values of [[ready, generic], [generic, ready]]) {
      assert.deepEqual(selectApprovedTemplate('order-ready', values), { ...selected, id: '456', language: 'es' });
    }
    assert.equal(selectApprovedTemplate('order-ready', [ready, { ...ready, id: '999' }]), null);
    assert.equal(selectApprovedTemplate('order-ready', [{ ...ready, status: 'PAUSED' }, ready]), null);
  });

  it('rejects unsupported metadata and invalid, missing, repeated or named placeholders', () => {
    for (const change of [
      { language: 'es_ES' }, { language: 'en' }, { status: 'PAUSED' }, { status: 'PENDING' },
      { category: 'MARKETING' }, { category: undefined }, { parameter_format: 'NAMED' },
      { id: 123 }, { id: '' }, { id: 'not-an-id' }, { components: null }, { components: [] },
      { components: [body, body] }, { components: [{ ...body, format: 'IMAGE' }] },
    ]) {
      assert.equal(selectApprovedTemplate('order-ready', [{ ...ready, ...change }]), null);
    }
    for (const text of ['{{2}}', '{{1}} {{1}}', '{{code}}', 'Hola', '{{1}} {{2}}', '{{1}} {', '{{{1}}}', '{{1}} {{x}}']) {
      assert.equal(selectApprovedTemplate('order-ready', [{ ...ready, components: [{ type: 'BODY', text }] }]), null);
    }
    for (const text of ['{{1}}', '{{2}} {{1}}', '{{1}} {{3}}', '{{1}} {{2}} {{3}}', '{{1}} {{link}}']) {
      const template = { ...ready, name: 'turno_creado', components: [{ type: 'BODY', text }] };
      assert.equal(selectApprovedTemplate('turn-created', [template]), null);
    }
  });

  it('allows static text and buttons but no components requiring extra send parameters', () => {
    const header = { type: 'HEADER', format: 'TEXT', text: 'Necto' };
    const footer = { type: 'FOOTER', text: 'Gracias' };
    const url = { type: 'URL', text: 'Contacto', url: 'https://example.test/contact' };
    const buttons = { type: 'BUTTONS', buttons: [
      url, { type: 'PHONE_NUMBER', text: 'Llámanos', phone_number: '+12025550123' },
      { type: 'QUICK_REPLY', text: 'Listo' },
    ] };
    const complete = { ...ready, components: [header, body, footer, buttons] };
    assert.deepEqual(selectApprovedTemplate('order-ready', [complete]), selected);
    for (const extra of [
      null, { type: 'CAROUSEL' }, { ...header, text: 'Hola {{1}}' }, { ...header, format: 'IMAGE' },
      { ...footer, text: '{{code}}' }, { type: 'BUTTONS', buttons: [] },
      ...[
        { ...url, url: url.url + '/{{1}}' }, { ...url, url: url.url + '/%7B%7B1%7D%7D' },
        { ...url, example: ['example'] }, { type: 'QUICK_REPLY', text: '{{1}}' }, { type: 'COPY_CODE', text: 'Copiar' },
      ].map(button => ({ type: 'BUTTONS', buttons: [button] })),
    ]) {
      assert.equal(selectApprovedTemplate('order-ready', [{ ...ready, components: [body, extra] }]), null);
    }
  });
});
