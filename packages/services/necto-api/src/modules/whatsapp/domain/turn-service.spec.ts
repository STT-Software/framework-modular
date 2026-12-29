import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isTurnRequest } from './turn-service';

describe('WhatsApp turn requests', () => {
  it('accepts explicit requests, including greetings and polite expressions', () => {
    for (const text of [
      'Quiero sacar un turno', '¡Hola! Buenos días, quisiera un turno, por favor. Gracias.',
      '  ME GUSTARÍA \n pedir  un TURNO  ', 'Buenas tardes, porfa, necesito tomar un turno.',
      'Solicito un turno', 'Asígneme un turno, muchas gracias', 'Deseo obtener un turno',
      'Quiero unirme a la fila', 'Por favor, quiero entrar a la fila.',
    ]) assert.equal(isTurnRequest(text), true, text);
  });

  it('does not infer a request from a topic, menu interaction, question or existing ticket', () => {
    for (const text of [
      '', '¡Hola!', 'Turnos', '1', 'Un turno', 'Sacar un turno', '¿Quiero un turno?',
      '¿Cómo puedo sacar un turno?', 'Puedo pedir un turno', '¿Hay turnos?', 'Cómo va la fila',
      'Quiero ver mi turno', 'Quisiera consultar un turno', 'Ya tengo un turno', 'Dame otro turno',
      'Quiero un turno de trabajo', 'Necesito un turno nocturno', '«Quiero sacar un turno»',
    ]) assert.equal(isTurnRequest(text), false, text);
  });

  it('rejects opt-outs, negations, mixed requests and extra instructions', () => {
    for (const text of [
      'BAJA', 'No quiero sacar un turno', 'No, gracias. Quiero un turno', 'Cancelar mi turno',
      'Quiero sacar un turno y pedir un café', 'Mi pedido. Quiero un turno', 'Quiero un turno o un pedido',
      'Quiero sacar un turno, pero no ahora', 'Quiero sacar un turno. STOP', 'Quiero un turno 🚫',
    ]) assert.equal(isTurnRequest(text), false, text);
  });
});
