import type { PedidosProfileId } from './catalog';
import type { BotReplyResult, ChannelConfigState, Conversation, OrderNotificationEventType } from './conversation';
import { roundMoney } from './money';
import type { PedidosOrder } from './order';
import type { CatalogProduct } from './storefront';

const STAGE_LABELS = {
  new: 'Nuevo', confirmed: 'Confirmado', preparing: 'En preparación', ready: 'Listo',
  in_transit: 'En camino', delivered: 'Entregado', cancelled: 'Cancelado',
};
const pesos = new Intl.NumberFormat('es-CO');
const pesosWithCents = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function formatCOP(amount: number): string {
  const value = roundMoney(amount);
  const formatter = Number.isInteger(value) ? pesos : pesosWithCents;
  return (value < 0 ? '-$ ' : '$ ') + formatter.format(Math.abs(value));
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function formatOrderNotificationMessage(
  eventType: OrderNotificationEventType,
  order: PedidosOrder,
  businessName: string,
  profile: PedidosProfileId,
): string {
  const firstName = order.customerName.trim().split(/\s+/)[0] || "cliente";
  const brand = businessName.trim() || "nuestra tienda";
  const stageLabel = STAGE_LABELS[order.stage];

  switch (eventType) {
    case "confirmed":
      return `Hola ${firstName}, en ${brand} confirmamos tu pedido ${order.code} por ${formatCOP(order.total)}. Te avisaremos apenas pase a preparación.`;
    case "preparing":
      if (profile === "food") {
        return `Hola ${firstName}, tu pedido ${order.code} ya entró en cocina en ${brand}. Muy pronto saldrá recién preparado.`;
      }
      if (profile === "fashion") {
        return `Hola ${firstName}, ya estamos empacando tu pedido ${order.code} en ${brand}. Te avisaremos apenas quede listo para despacho.`;
      }
      if (profile === "services") {
        return `Hola ${firstName}, tu solicitud ${order.code} ya está en atención con nuestro equipo en ${brand}.`;
      }
      return `Hola ${firstName}, ya estamos preparando tu pedido ${order.code} en ${brand}. Muy pronto estará listo.`;
    case "ready":
      if (profile === "services") {
        return `Hola ${firstName}, tu servicio ${order.code} en ${brand} ya está por finalizar.`;
      }
      if (profile === "food" && order.modality !== "pickup") {
        return `Hola ${firstName}, tu pedido ${order.code} ya salió de cocina en ${brand} y está listo para salir a domicilio.`;
      }
      return order.modality === "pickup"
        ? `¡Buenas noticias, ${firstName}! Tu pedido ${order.code} ya está listo para recoger en ${brand}.`
        : `Hola ${firstName}, tu pedido ${order.code} ya está empacado y listo para despacho desde ${brand}.`;
    case "in_transit":
      if (profile === "services") {
        return `Hola ${firstName}, tu servicio ${order.code} con ${brand} ya se encuentra en curso.`;
      }
      if (profile === "fashion" && order.carrier && order.trackingNumber) {
        return `¡Tu pedido ${order.code} fue despachado! Salió con ${order.carrier} bajo la guía ${order.trackingNumber}.`;
      }
      return order.carrier && order.trackingNumber
        ? `¡Tu pedido ${order.code} va en camino! Salió con ${order.carrier} bajo la guía ${order.trackingNumber}.`
        : `¡Tu pedido ${order.code} va en camino! Nuestro repartidor se dirige hacia tu dirección.`;
    case "delivered":
      return `¡Pedido ${order.code} entregado! Gracias por confiar en ${brand}, ${firstName}. Si necesitas algo más, escríbenos por este chat.`;
    case "cancelled":
      return `Hola ${firstName}, te informamos que tu pedido ${order.code} en ${brand} fue cancelado${order.cancellation?.reason ? ` (${order.cancellation?.reason})` : ""}. Si deseas reprogramarlo, respóndenos aquí.`;
    case "paid":
      return `¡Pago confirmado, ${firstName}! Registramos el abono de ${formatCOP(order.total)} para tu pedido ${order.code} en ${brand}.`;
    case "delivery_incident":
      return `Hola ${firstName}, se presentó una novedad en la entrega de tu pedido ${order.code}${order.carrier ? ` con ${order.carrier}` : ""}. Un asesor de ${brand} te ayudará a coordinar el reintento cuanto antes.`;
    case "advanced":
    default:
      return `Hola ${firstName}, actualizamos tu pedido ${order.code} en ${brand} al estado: ${stageLabel}.`;
  }
}

export function generateLocalBotReply(
  customerText: string,
  conv: Conversation,
  linkedOrders: PedidosOrder[],
  catalogProducts: CatalogProduct[],
  config: ChannelConfigState,
): BotReplyResult {
  const normalized = normalizeText(customerText);
  const firstName = conv.contact.name.trim().split(/\s+/)[0] || "hola";
  const sortedOrders = [...linkedOrders].sort((a, b) =>
    b.updatedAt.getTime() - a.updatedAt.getTime(),
  );
  const latestOrder = sortedOrders[0];

  const tonePrefix =
    config.personality === "professional"
      ? `Estimado/a ${firstName}, `
      : config.personality === "concise"
        ? ""
        : `¡Hola ${firstName}! `;

  // 1. Human escalation or claim
  if (
    config.autoEscalateClaims && /(asesor|humano|persona|agente|reclamo|queja|problema|danado|equivocado|cancelar|reembolso|devolucion|mal estado|no ha llegado|no llego)/.test(
      normalized,
    )
  ) {
    return {
      text: `${tonePrefix}entiendo la situación y quiero que la resolvamos rápido. Ya escalé esta conversación a un asesor humano para que revise tu caso personalmente en los próximos minutos.`,
      requestHuman: true,
      traceability: {
        flow: "Escalamiento a asesor",
        moduleTag: "Soporte",
        suggestedAction: "Tomar conversación y validar caso del cliente",
        confidence: 0.96,
        ...(latestOrder ? { orderId: latestOrder.id } : {}),
      },
    };
  }

  const faq = config.faqs.find(item => normalizeText(item.question) === normalized);
  if (faq) {
    return {
      text: faq.answer,
      traceability: { flow: "Preguntas frecuentes", moduleTag: "Atención", suggestedAction: "Verificar respuesta", confidence: 1 },
    };
  }

  // 2. Order tracking
  if (
    /(pedido|guia|rastreo|tracking|donde va|estado|cuando llega|envio|camino|transportadora)/.test(
      normalized,
    )
  ) {
    if (latestOrder) {
      const stageLabel = STAGE_LABELS[latestOrder.stage] ?? latestOrder.stage;
      const trackingSnippet =
        latestOrder.carrier && latestOrder.trackingNumber
          ? ` Va con ${latestOrder.carrier} y tu número de guía es ${latestOrder.trackingNumber}.`
          : "";
      const paymentSnippet = latestOrder.paid
        ? " El pago ya está confirmado."
        : ` Tiene saldo pendiente de ${formatCOP(latestOrder.total)}.`;
      return {
        text: `${tonePrefix}tu pedido ${latestOrder.code} (${formatCOP(latestOrder.total)}) se encuentra en estado "${stageLabel}".${trackingSnippet}${paymentSnippet}`,
        traceability: {
          flow: "Seguimiento de pedido",
          moduleTag: "Pedidos",
          suggestedAction: "Compartir actualización logística",
          confidence: 0.95,
          orderId: latestOrder.id,
        },
      };
    }

    const trackingTpl = config.templates.find((tpl) => tpl.key === "tracking");
    return {
      text:
        trackingTpl?.text ??
        `${tonePrefix}compárteme tu código de pedido (ej. P-010) o el teléfono con el que compraste para revisar el seguimiento de inmediato.`,
      traceability: {
        flow: "Consulta de seguimiento",
        moduleTag: "Pedidos",
        suggestedAction: "Solicitar código de pedido",
        confidence: 0.88,
      },
    };
  }

  // 3. Payment & verification
  if (
    /(pago|pagar|nequi|daviplata|transferencia|bancolombia|tarjeta|contra entrega|efectivo|comprobante|cuenta|pse)/.test(
      normalized,
    )
  ) {
    const paymentTpl = config.templates.find((tpl) => tpl.key === "payment");
    const unpaidOrder = sortedOrders.find(
      (order) => !order.paid && order.stage !== "cancelled",
    );
    const extra = unpaidOrder
      ? ` Veo pendiente tu pedido ${unpaidOrder.code} por ${formatCOP(unpaidOrder.total)}; apenas envíes el comprobante lo marcamos como pagado.`
      : "";
    return {
      text: `${paymentTpl?.text ?? "Aceptamos transferencia Bancolombia, Nequi, Daviplata, tarjeta y contra entrega."}${extra}`,
      traceability: {
        flow: "Validación de pago",
        moduleTag: "Pagos",
        suggestedAction: unpaidOrder
          ? `Verificar pago de ${unpaidOrder.code}`
          : "Confirmar medio de pago",
        confidence: 0.93,
        ...(unpaidOrder ? { orderId: unpaidOrder.id } : {}),
      },
    };
  }

  // 4. Hours & location
  if (
    /(ubicacion|direccion|horario|donde estan|tienda|recoger|abierto|hora)/.test(
      normalized,
    )
  ) {
    const days =
      config.workDays.length > 0 ? config.workDays.join(", ") : "Lunes a Sábado";
    return {
      text: `${tonePrefix}atendemos ${days} de ${config.openTime} a ${config.closeTime}. Hacemos domicilios en la ciudad, retiros en tienda y envíos nacionales.`,
      traceability: {
        flow: "Información de tienda",
        moduleTag: "Atención",
        suggestedAction: "Confirmar modalidad de entrega",
        confidence: 0.91,
      },
    };
  }

  // 5. Catalog / product match
  const availableProducts = catalogProducts.filter((product) => product.available);
  const matchedProducts = availableProducts.filter((product) => {
    const nameTokens = normalizeText(product.name)
      .split(/\s+/)
      .filter((token) => token.length >= 4);
    return nameTokens.some((token) => normalized.includes(token));
  });

  if (
    matchedProducts.length > 0 ||
    /(catalogo|menu|precio|precios|cuanto cuesta|productos|disponible|opciones|combos|oferta)/.test(
      normalized,
    )
  ) {
    const featured =
      matchedProducts.length > 0
        ? matchedProducts.slice(0, 3)
        : availableProducts.slice(0, 4);
    if (featured.length > 0) {
      const list = featured
        .map((item) => `• ${item.name} — ${formatCOP(item.price)}`)
        .join("\n");
      return {
        text: `${tonePrefix}estas son las opciones disponibles ahora mismo:\n${list}\n\nSi deseas pedir alguna, indícame cantidad y dirección de entrega.`,
        traceability: {
          flow: "Consulta de catálogo",
          moduleTag: "Catálogo",
          suggestedAction: "Recomendar producto y cerrar pedido",
          confidence: 0.92,
        },
      };
    }

    const menuTpl = config.templates.find((tpl) => tpl.key === "menu");
    return {
      text:
        menuTpl?.text ??
        `${tonePrefix}cuéntame qué producto estás buscando y te comparto disponibilidad y precio de inmediato.`,
      traceability: {
        flow: "Consulta de catálogo",
        moduleTag: "Catálogo",
        suggestedAction: "Enviar catálogo actualizado",
        confidence: 0.87,
      },
    };
  }

  // 6. Purchase intent
  if (
    /(quiero|pedir|comprar|llevo|ordenar|domicilio|encargar|cotizar)/.test(
      normalized,
    )
  ) {
    return {
      text: `${tonePrefix}con mucho gusto te ayudo a registrar tu pedido. Confírmame por favor: 1) productos y cantidades, 2) dirección o si recoges en tienda, y 3) medio de pago preferido.`,
      traceability: {
        flow: "Captura de pedido",
        moduleTag: "Ventas",
        suggestedAction: "Crear pedido desde conversación",
        confidence: 0.9,
      },
    };
  }

  // 7. General fallback
  return {
    text: `${tonePrefix}recibí tu mensaje. Puedo ayudarte con nuestro catálogo y precios, tomar un pedido nuevo, revisar el seguimiento de una entrega o validar un pago. ¿Qué necesitas hoy?`,
    traceability: {
      flow: "Asistente general",
      moduleTag: "Bot IA",
      suggestedAction: "Clasificar necesidad del cliente",
      confidence: 0.82,
    },
  };
}
