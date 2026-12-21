import type { ChannelConfigState } from './conversation';

// Legacy clients can submit these fields, but only the server determines provider availability.
export const LOCAL_CHANNEL = { whatsappConnected: false, modelName: 'local-rules' } as const;

export const DEFAULT_CHANNEL_CONFIG: ChannelConfigState = {
  ...LOCAL_CHANNEL,
  temperature: 0.4,
  maxTokens: 1024,
  assistantName: "Asistente Necto",
  personality: "friendly",
  treatment: "tu",
  responseStyle: "guided",
  useEmojis: true,
  autoEscalateClaims: true,
  instructions:
    "Atiende en español colombiano cordial y claro. Comparte precios exactos del catálogo, confirma dirección y medio de pago antes de cerrar un pedido, y escala a un asesor humano ante reclamos, cancelaciones o solicitudes especiales.",
  welcomeMessage:
    "¡Hola! Soy el Asistente Necto. Puedo compartirte nuestro catálogo, tomar tu pedido o ayudarte con el seguimiento de tu envío. ¿En qué te ayudo hoy?",
  handoffRules:
    "Escalar inmediatamente a un asesor humano ante reclamos, solicitud de reembolso, facturación electrónica especial o cuando el cliente pida hablar con una persona.",
  guardrails:
    "No inventar precios ni tiempos de entrega fuera de la política del negocio. Confirmar siempre ciudad, dirección y medio de pago antes de cerrar un pedido.",
  faqs: [
    {
      id: "faq-envios",
      question: "¿Hacen envíos a todo el país?",
      answer:
        "Sí, realizamos domicilios locales el mismo día y envíos nacionales a toda Colombia con Coordinadora, Servientrega, Envía, TCC e InterRapidísimo.",
    },
    {
      id: "faq-pagos",
      question: "¿Qué medios de pago aceptan?",
      answer:
        "Aceptamos únicamente los medios de pago habilitados en la configuración del negocio. Consúltanos y te confirmamos las opciones vigentes para tu pedido.",
    },
    {
      id: "faq-garantia",
      question: "¿Cómo funciona la garantía o cambios?",
      answer:
        "Si tu producto llega con algún inconveniente, escríbenos dentro de los primeros 5 días hábiles y un asesor gestionará el cambio sin costo adicional.",
    },
  ],
  autoQuoteServices: true,
  servicesNote:
    "Incluye cálculo estimado de domicilio local y tarifa base de envío nacional según ciudad de destino.",
  businessHoursEnabled: true,
  openTime: "08:00",
  closeTime: "20:00",
  workDays: [
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ],
  outOfHoursMessage:
    "Hola, en este momento estamos fuera de nuestro horario de atención (8:00 a 20:00). Déjanos tu consulta o pedido y nuestro equipo te responderá a primera hora.",
  masterAutoReply: true,
  whatsappNumber: "",
  knowledgeNotes:
    "Domicilios locales, retiros en tienda y envíos nacionales según las modalidades y medios de pago habilitados en la configuración del negocio.",
  templates: [
    {
      id: "tpl-menu",
      key: "menu",
      label: "Catálogo y menú",
      text: "Hola, aquí puedes revisar nuestros productos disponibles con precios actualizados. Cuéntame cuál te interesa y te ayudo a armar tu pedido.",
    },
    {
      id: "tpl-location",
      key: "location",
      label: "Ubicación y horarios",
      text: "Atendemos de lunes a sábado de 8:00 a. m. a 8:00 p. m. Realizamos domicilios en la ciudad, retiros en tienda y envíos a todo el país.",
    },
    {
      id: "tpl-payment",
      key: "payment",
      label: "Medios de pago",
      text: "Aceptamos únicamente los medios de pago habilitados en la configuración del negocio. Indícanos cómo deseas pagar y te confirmamos las opciones vigentes.",
    },
    {
      id: "tpl-tracking",
      key: "tracking",
      label: "Seguimiento de pedido",
      text: "Con gusto reviso el estado de tu envío. Compárteme el código de tu pedido (por ejemplo P-010) y te confirmo la transportadora y tu número de guía.",
    },
  ],
};
