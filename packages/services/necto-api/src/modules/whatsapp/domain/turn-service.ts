// Selecting Turnos or asking about a ticket does not request a new one.
export function isTurnRequest(text: string): boolean {
  const request = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[\s¡!,.:;]+/gu, ' ').trim()
    .replace(/^(?:hola )?(?:buenos dias |buenas tardes |buenas noches |buenas )?/, '')
    .replace(/^(?:por favor|porfa) /, '')
    .replace(/ (?:muchas )?gracias$/, '').replace(/ (?:por favor|porfa)$/, '');

  return /^(?:quiero|quisiera|necesito|deseo|me gustaria) (?:(?:sacar|pedir|tomar|solicitar|obtener) )?un turno$/.test(request)
    || /^(?:solicito|dame|deme|asigname|asigneme) un turno$/.test(request)
    || /^(?:quiero|quisiera|necesito|deseo|me gustaria) (?:entrar|unirme) a la fila$/.test(request);
}
