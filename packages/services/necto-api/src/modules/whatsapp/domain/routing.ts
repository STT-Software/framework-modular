import type { WhatsAppRequest } from './channel';
import type { AssignedRoute } from './events';

/** Keep references separate from the Graph payload and from the idempotency key. */
export function requestRoute(request: WhatsAppRequest, inbound?: AssignedRoute): AssignedRoute {
  if (request.module === 'turnos') return { module: 'turnos', ticketId: request.ticketId };
  if (request.event !== 'reply') return { module: 'pedidos', orderId: request.orderId };
  return {
    module: 'pedidos', conversationId: request.conversationId,
    ...(inbound?.module === 'pedidos' && inbound.orderId ? { orderId: inbound.orderId } : {}),
  };
}

export function moduleRoute(module: AssignedRoute['module']): AssignedRoute {
  return module === 'turnos' ? { module, ticketId: null } : { module };
}

/** Only copy recognized fields from stored routes. An unscoped outbound cannot establish context. */
export function storedRoute(route: AssignedRoute | undefined, outbound?: string): AssignedRoute | null {
  if (!route || (outbound !== undefined && route.module !== outbound)) return null;
  const valid = (id: unknown): id is string => typeof id === 'string' && !!id.trim();
  if (route.module === 'turnos') {
    if (!valid(route.ticketId) && !(outbound === undefined && route.ticketId === null)) return null;
    return { module: 'turnos', ticketId: route.ticketId };
  }
  if (route.module !== 'pedidos') return null;
  const { orderId, conversationId } = route;
  if ((orderId !== undefined && !valid(orderId)) || (conversationId !== undefined && !valid(conversationId))
    || (outbound !== undefined && !orderId && !conversationId)) return null;
  return { module: 'pedidos', ...(orderId && { orderId }), ...(conversationId && { conversationId }) };
}
