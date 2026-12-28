export type MenuModule = 'turnos' | 'pedidos';
export type MenuChoice = MenuModule | 'advisor';
export type MenuState = 'idle' | 'menu' | MenuChoice | 'closed' | 'opted-out';
export type MenuInput = { text: string } | { choice: MenuChoice };

export interface MenuResult {
  state: MenuState;
  reply: string | null;
  buttons: { id: MenuChoice; title: string }[];
}

// Keep the numbers stable if a module is disabled between the prompt and the answer.
const choices: readonly MenuChoice[] = ['turnos', 'pedidos', 'advisor'];
const titles: Record<MenuChoice, string> = { turnos: 'Turnos', pedidos: 'Pedidos', advisor: 'Asesor' };

export function welcomeMenu(name: string, modules: readonly MenuModule[]) {
  const business = [...name.replace(/[\s\p{Cc}]+/gu, ' ').trim()].slice(0, 120).join('');
  const buttons = choices.filter(id => id === 'advisor' || modules.includes(id)).map(id => ({ id, title: titles[id] }));
  const hello = business ? '¡Hola! Te damos la bienvenida a ' + business + '.' : '¡Hola!';
  const options = buttons.map(({ id, title }) => (choices.indexOf(id) + 1) + '. ' + title);
  return { greeting: [hello + ' Elige una opción o escribe su número.', ...options].join('\n'), buttons };
}

function result(state: MenuState, reply: string | null = null): MenuResult {
  return { state, reply, buttons: [] };
}

function open(choice: MenuChoice): MenuResult {
  const confirmation = choice === 'advisor' ? 'Solicitaste atención de un asesor.' : 'Estás en ' + titles[choice] + '.';
  return result(choice, confirmation + ' Escribe «Menú» para cambiar o «Finalizar» para cerrar.');
}

function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    .replace(/^(?:hola|buenos dias|buenas tardes|buenas noches|buenas)\b */, '')
    .replace(/^por favor /, '').replace(/ (?:por favor|porfa|gracias)$/, '');
}

export function isOptOut(message: string): boolean {
  const text = normalize(message);
  return /^(?:stop|baja|salir|cancelar|unsubscribe|darme de baja|dame de baja|quiero darme de baja|no me escriban(?: mas)?)$/.test(text)
    || /^(?:no (?:quiero |deseo )?recibir|(?:quiero )?dejar de recibir|no mas) (?:mas )?(?:mensajes|avisos|notificaciones)(?: por whatsapp)?$/.test(text);
}

function asksForAdvisor(text: string): boolean {
  return /^(?:una? )?(?:asesora?(?: human[oa])?|agente(?: humano)?|humano|persona|atencion humana)$/.test(text)
    || /\b(?:hablar|comunicarme|conversar|chatear|contactar|pasame|pasar|me pasas|comunicame|me atiend[ae]) (?:con |a )?(?:una? |el |la )?(?:asesora?|agente|persona|humano|ser humano|alguien|operadora?)\b/.test(text)
    || /\b(?:quiero|quisiera|necesito|solicito|prefiero) (?:una? )?(?:asesora?|agente|humano|atencion humana)\b/.test(text);
}

// A topic alone, a negative or a mixed request is not enough evidence to choose a destination.
function intent(text: string): MenuModule | null {
  const turns = /\b(?:turnos?|fila|cola)\b/.test(text);
  const orders = /\b(?:pedidos?|comprar|encargar|ordenar)\b/.test(text)
    || /\bpedir (?!(?:(?:un|mi|el|otro) )?turnos?\b)/.test(text);
  if (turns === orders) return null;
  if (turns) {
    if (/\b(?:trabajo|laboral|nocturno|rotativo)\b/.test(text)) return null;
    return /\b(?:(?:sacar|pedir|tomar|solicitar|obtener|consultar|ver|quiero|quisiera|necesito|deseo|me gustaria) (?:un |el |otro )?turno|mi turno|(?:entrar|unirme) a la fila|como va la fila)\b/.test(text)
      ? 'turnos' : null;
  }
  if (/\b(?:mi pedido|mis pedidos|(?:hacer|realizar|crear|ver|consultar|rastrear|seguir|quiero|quisiera|necesito) (?:un |otro |el )?pedido|estado del pedido)\b/.test(text)) {
    return 'pedidos';
  }
  if (/\b(?:ayuda|favor|informacion|info|permiso|disculpas|cita|reserva|trabajo|asesoria|presupuesto|cotizacion|direccion|reembolso)\b/.test(text)) return null;
  const purchase = /\b(?:quiero|quisiera|necesito|deseo|me gustaria|puedo|podria) comprar\b/.test(text);
  const quantity = /\b(?:pedir|encargar|ordenar) (?:una?|unos|unas|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+) \p{L}/u.test(text);
  return purchase || quantity ? 'pedidos' : null;
}

// An absent quote has no effect. An explicitly unresolved quote must not reuse a different module's context.
export function decideMenu(name: string, modules: readonly MenuModule[], state: MenuState, input: MenuInput,
  quoted?: MenuModule | null): MenuResult {
  const text = 'text' in input ? normalize(input.text) : '';
  if (state === 'opted-out' || ('text' in input && isOptOut(input.text))) return result('opted-out');
  if (/^(?:finalizar|cerrar|terminar|fin)(?: (?:la |el )?(?:conversacion|chat))?$/.test(text)) {
    return result('closed', 'Conversación finalizada.');
  }

  const showMenu = (): MenuResult => {
    const { greeting, buttons } = welcomeMenu(name, modules);
    return { state: 'menu', reply: greeting, buttons };
  };
  if (/^(?:menu|menu principal|volver al menu|(?:ver|mostrar) (?:el )?menu)$/.test(text)) return showMenu();
  if (state === 'advisor') return result(state);
  const negative = /\b(?:no|ni|nunca|tampoco|sin|excepto)\b/.test(text);
  if (!negative && asksForAdvisor(text)) return open('advisor');
  if (quoted !== undefined) return quoted && modules.includes(quoted) ? result(quoted) : showMenu();
  if (state === 'turnos' || state === 'pedidos') return modules.includes(state) ? result(state) : showMenu();

  const enabled = (id: MenuChoice) => id === 'advisor' || modules.includes(id);
  if ('choice' in input) {
    return state === 'menu' && enabled(input.choice) ? open(input.choice) : showMenu();
  }
  const label = choices.find(id => text === titles[id].toLowerCase());
  if (label) return enabled(label) ? open(label) : showMenu();
  const option = choices.find((_, index) => text === String(index + 1));
  if (option) return state === 'menu' && enabled(option) ? open(option) : showMenu();

  const destination = negative ? null : intent(text);
  if (destination) return enabled(destination) ? open(destination) : showMenu();
  if (state === 'menu') return open('advisor');
  const [only, second] = choices.filter(id => id !== 'advisor' && modules.includes(id));
  if (!only) return open('advisor');
  return second ? showMenu() : open(only);
}
