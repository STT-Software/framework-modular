import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decideMenu, type MenuChoice, type MenuInput, type MenuModule, type MenuState, welcomeMenu } from './welcome-menu';

const shop = 'Café Central';
const both = ['turnos', 'pedidos'] as const;
const choices = [...both, 'advisor'] as const;
const states: MenuState[] = ['idle', 'menu', ...choices, 'closed', 'opted-out'];
const input = (state: MenuState, text: string, modules: readonly MenuModule[] = both) =>
  decideMenu(shop, modules, state, { text });
const silent = (state: MenuState) => ({ state, reply: null, buttons: [] });

describe('WhatsApp welcome menu', () => {
  it('offers only current modules and an advisor in a stable order, without shared mutable buttons', () => {
    const menu = welcomeMenu(shop, ['pedidos', 'turnos', 'pedidos']);
    assert.deepEqual(menu.buttons, [
      { id: 'turnos', title: 'Turnos' }, { id: 'pedidos', title: 'Pedidos' }, { id: 'advisor', title: 'Asesor' },
    ]);
    assert.match(menu.greeting, /Café Central/);
    assert.match(menu.greeting, /1\. Turnos\n2\. Pedidos\n3\. Asesor/);
    menu.buttons[0].title = 'Changed';
    assert.equal(welcomeMenu(shop, both).buttons[0].title, 'Turnos');
    const reduced = welcomeMenu(shop, ['pedidos']);
    assert.deepEqual(reduced.buttons.map(button => button.id), ['pedidos', 'advisor']);
    assert.doesNotMatch(reduced.greeting, /Turnos/);
    assert.match(reduced.greeting, /2\. Pedidos\n3\. Asesor/);
    assert.deepEqual(welcomeMenu(shop, []).buttons.map(button => button.id), ['advisor']);
  });

  it('bounds the greeting and button labels even for long multibyte or empty business names', () => {
    for (const name of ['   ', '☕️'.repeat(3000), '🍎'.repeat(3000), 'A\n\r  B\t C']) {
      const { greeting, buttons } = welcomeMenu(name, both);
      assert.ok(greeting.length > 0 && greeting.length <= 1024);
      assert.doesNotMatch(greeting, /\p{Cs}/u);
      assert.equal(greeting.split('\n').length, 4);
      assert.ok(buttons.length <= 3 && buttons.every(({ title }) => title.length > 0 && title.length <= 20));
    }
  });

  it('greets a new contact once and sends a second unclear message to a human', () => {
    const { greeting, buttons } = welcomeMenu(shop, both);
    for (const text of ['Hola', 'BUENAS TARDES', '¿Me ayudas?', '🙋', '¿A qué hora abren?']) {
      assert.deepEqual(input('idle', text), { state: 'menu', reply: greeting, buttons });
      assert.equal(input('menu', text).state, 'advisor');
    }
    assert.deepEqual(input('advisor', 'Todavía necesito ayuda'), silent('advisor'));
  });

  it('recognizes module names directly and accepts buttons and numbers only in the current menu', () => {
    for (const [index, choice] of choices.entries()) {
      const variants: MenuInput[] = [{ choice }, { text: String(index + 1) }, { text: ['turnos', 'PEDIDOS', 'Asesor'][index] }];
      for (const variant of variants) {
        const selected = decideMenu(shop, both, 'menu', variant);
        assert.equal(selected.state, choice);
        assert.deepEqual(selected.buttons, []);
        assert.match(selected.reply!, /Menú.*Finalizar/);
        assert.doesNotMatch(selected.reply!, /cread|registrad|confirmad|en breve|ya te atiende/i);
        assert.ok(selected.reply!.length < 130);
      }
      for (const state of ['idle', 'closed'] as const) {
        assert.equal(decideMenu(shop, both, state, { choice }).state, 'menu');
        assert.equal(input(state, String(index + 1)).state, 'menu');
      }
    }
    assert.equal(input('idle', 'Pedidos').state, 'pedidos');
    assert.equal(input('idle', 'Turnos').state, 'turnos');
    assert.equal(input('idle', 'Turnos', ['pedidos']).state, 'menu');
  });

  it('recognizes clear requests without mistaking a request for a ticket for an order', () => {
    const examples: Record<MenuModule, string[]> = {
      turnos: [
        'Quiero sacar un turno', '¿Puedo pedir un turno?', 'Quisiera un turno, por favor.',
        '¿Cuánto falta para mi turno?', 'Quiero entrar a la fila', '¿Cómo va la fila?',
      ],
      pedidos: [
        'Hola, quiero pedir dos cafés', 'Quisiera hacer un pedido', 'Quiero comprar pan',
        '¿Dónde está mi pedido?', 'Quiero encargar 3 empanadas', 'Necesito consultar el pedido',
      ],
    };
    for (const destination of both) {
      for (const text of examples[destination]) {
        for (const state of ['idle', 'menu', 'closed'] as const) assert.equal(input(state, text).state, destination, text);
      }
    }
  });

  it('does not guess from negations, mixed topics, substrings or unrelated requests', () => {
    for (const text of [
      'No quiero un turno', 'Nunca pedí un turno', 'No quiero un asesor', 'No quiero hacer un pedido',
      '¿Turnos o pedidos?', 'Quiero un turno y un pedido', 'Quiero pedir dos cafés y sacar un turno',
      'Necesito información', 'Quiero pedir un favor', 'Quiero pedir una cita', 'Quiero pedir información',
      'Quiero ordenar mi habitación', '¿Cómo cambio mi turno de trabajo?', 'Se ha despedido', 'El asesoramiento',
    ]) assert.equal(input('idle', text).state, 'menu', text);
  });

  it('opens the only module directly and never silently redirects an obsolete or invalid option', () => {
    for (const module of both) {
      assert.equal(input('idle', 'Hola', [module, module]).state, module);
      assert.equal(input('closed', 'Buenas noches', [module]).state, module);
      assert.equal(input(module, 'Menú', [module]).state, 'menu');
    }
    for (const variant of [
      { choice: 'turnos' }, { choice: 'invalid' as MenuChoice }, { text: '1' }, { text: 'Turnos' },
      { text: 'Quiero sacar un turno' },
    ] satisfies MenuInput[]) {
      const result = decideMenu(shop, ['pedidos'], 'menu', variant);
      assert.equal(result.state, 'menu');
      assert.deepEqual(result.buttons.map(button => button.id), ['pedidos', 'advisor']);
    }
    assert.equal(input('turnos', 'Hola', ['pedidos']).state, 'menu');
    assert.equal(input('menu', '2', ['pedidos']).state, 'pedidos');
    assert.equal(input('idle', 'Hola', []).state, 'advisor');
  });

  it('keeps an active module silent until an explicit switch, even with an old selection', () => {
    for (const module of both) {
      for (const text of ['Hola', '2', 'Pedidos', 'Quiero un turno', '¿Dónde está mi pedido?', 'Mi menú del día']) {
        assert.deepEqual(input(module, text), silent(module));
      }
      assert.deepEqual(decideMenu(shop, both, module, { choice: 'advisor' }), silent(module));
      assert.equal(input(module, '¡MENÚ!').state, 'menu');
      assert.equal(input(module, 'Quiero hablar con un asesor').state, 'advisor');
    }
    const menu = input('turnos', 'Volver al menú');
    assert.equal(input(menu.state, '2').state, 'pedidos');
  });

  it('acknowledges a human request once and does not divert subsequent messages to a module', () => {
    for (const text of ['Asesor', 'Un asesor humano', 'Quiero hablar con una persona', 'Pásame con alguien', 'Atención humana']) {
      const result = input('idle', text, ['pedidos']);
      assert.equal(result.state, 'advisor');
      assert.match(result.reply!, /asesor/);
    }
    for (const text of ['¡Hola!', 'Quiero pedir dos cafés', 'Quiero un turno', 'Asesor', '1', 'Pedidos']) {
      assert.deepEqual(input('advisor', text), silent('advisor'));
    }
    assert.deepEqual(decideMenu(shop, both, 'advisor', { choice: 'turnos' }), silent('advisor'));
    assert.equal(input('advisor', 'Menú').state, 'menu');
    assert.equal(input('advisor', 'Finalizar').state, 'closed');
  });

  it('closes only on an explicit command and treats the next message as a new conversation', () => {
    for (const command of ['Finalizar', 'cerrar conversación', 'Cerrar la conversación', 'TERMINAR EL CHAT']) {
      const closed = input('turnos', command);
      assert.equal(closed.state, 'closed');
      assert.deepEqual(closed.buttons, []);
      assert.equal(input(closed.state, 'Hola').state, 'menu');
      assert.equal(input(closed.state, 'Quiero pedir dos cafés').state, 'pedidos');
    }
    assert.deepEqual(input('pedidos', 'Finalizar mi pedido'), silent('pedidos'));
    assert.equal(input('idle', 'Cancelar mi pedido').state, 'pedidos');
  });

  it('never replies to an opt-out or restarts it through greetings, commands or button taps', () => {
    for (const state of states) {
      for (const command of ['STOP', '  baja  ', '¡Salir!', 'CANCELAR', 'Unsubscribe', 'Baja por favor']) {
        assert.deepEqual(input(state, command), silent('opted-out'));
      }
    }
    for (const text of ['Hola', 'Menú', 'Finalizar', 'Asesor', 'Quiero un turno', '1']) {
      assert.deepEqual(input('opted-out', text), silent('opted-out'));
    }
    for (const choice of choices) {
      assert.deepEqual(decideMenu(shop, both, 'opted-out', { choice }), silent('opted-out'));
    }
  });
});
