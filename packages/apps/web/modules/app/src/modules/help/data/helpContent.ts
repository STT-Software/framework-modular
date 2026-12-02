export const HELP_WHATSAPP_URL =
  "https://api.whatsapp.com/send?phone=573145793333&text=Hola!%20Necesito%20ayuda%20con%20Necto";

export const HELP_SUPPORT_EMAIL = "soporte@necto.co";

export type HelpCategorySlug =
  | "gestion-de-cuenta"
  | "negocios-y-espacios"
  | "accesos-y-equipo"
  | "modulo-pedidos"
  | "modulo-turnos"
  | "legal-y-privacidad";

export type HelpCategoryIconName =
  | "account"
  | "business"
  | "access"
  | "orders"
  | "queues"
  | "legal";

export interface HelpFaqArticle {
  id: string;
  categorySlug: HelpCategorySlug;
  group: string;
  question: string;
  excerpt: string;
  answer: string;
  keywords: readonly string[];
  linkTo?: { label: string; to: string };
}

export interface HelpCategoryInfo {
  slug: HelpCategorySlug;
  title: string;
  description: string;
  icon: HelpCategoryIconName;
  tint: "cream" | "cyan";
}

export interface HelpGuideStep {
  title: string;
  detail: string;
}

export interface HelpGuideTrack {
  id: "primeros-pasos" | "pedidos" | "turnos";
  title: string;
  badge: string;
  summary: string;
  duration: string;
  steps: readonly HelpGuideStep[];
}

export const HELP_CATEGORIES: readonly HelpCategoryInfo[] = [
  {
    slug: "gestion-de-cuenta",
    title: "Gestión de cuenta",
    description: "Registro, datos de identidad, perfil principal y seguridad de tu sesión en Necto.",
    icon: "account",
    tint: "cream",
  },
  {
    slug: "negocios-y-espacios",
    title: "Negocios y espacios",
    description: "Crea organizaciones, edita su configuración, pausa operaciones o exporta listados CSV.",
    icon: "business",
    tint: "cyan",
  },
  {
    slug: "accesos-y-equipo",
    title: "Accesos OTP y equipo",
    description: "Invita administradores sin contraseña, gestiona códigos temporales de 10 minutos y roles.",
    icon: "access",
    tint: "cream",
  },
  {
    slug: "modulo-pedidos",
    title: "Módulo de Pedidos",
    description: "Catálogo, modalidades de entrega, logística, pagos, tiempos SLA y operadores por etapa.",
    icon: "orders",
    tint: "cyan",
  },
  {
    slug: "modulo-turnos",
    title: "Módulo de Turnos",
    description: "Configuración de filas, prioridades, horarios de atención y operadores en sala.",
    icon: "queues",
    tint: "cream",
  },
  {
    slug: "legal-y-privacidad",
    title: "Legal y privacidad",
    description: "Términos y Condiciones, protección de datos personales (Ley 1581) y control de cookies.",
    icon: "legal",
    tint: "cyan",
  },
];

export const HELP_ARTICLES: readonly HelpFaqArticle[] = [
  // 1. Gestión de cuenta
  {
    id: "register-account",
    categorySlug: "gestion-de-cuenta",
    group: "Registro y perfil",
    question: "¿Qué datos necesito para crear mi cuenta en Necto?",
    excerpt: "Usuario, correo electrónico válido, contraseña y documento de identidad o tributario.",
    answer:
      "Para registrarte en Necto necesitas definir tu usuario, contraseña con confirmación, correo electrónico válido, tipo y número de documento (CC, CE, PA o NIT) y aceptar los Términos y Condiciones. Una vez creada la cuenta podrás completar tu perfil inicial e ingresar al workspace.",
    keywords: ["registro", "crear", "cuenta", "documento", "cc", "nit", "contrasena"],
  },
  {
    id: "account-security",
    categorySlug: "gestion-de-cuenta",
    group: "Seguridad y sesión",
    question: "¿Qué hago si sospecho un acceso no autorizado en mi cuenta?",
    excerpt: "Cierra sesión de inmediato y contáctanos para proteger o desactivar el acceso.",
    answer:
      "Si detectas actividad inusual en tu cuenta, cambia tu contraseña de inmediato y comunícate con nuestro equipo por WhatsApp o al correo soporte@necto.co para revisar y desactivar cualquier acceso no autorizado. Recuerda no compartir tus credenciales personales con otras personas.",
    keywords: ["seguridad", "acceso", "no autorizado", "contrasena", "sesion", "fraude"],
  },
  {
    id: "close-account",
    categorySlug: "gestion-de-cuenta",
    group: "Seguridad y sesión",
    question: "¿Cómo solicito la cancelación o cierre de mi cuenta?",
    excerpt: "Puedes pedir el cierre desde los canales de soporte de Necto en cualquier momento.",
    answer:
      "Puedes solicitar la cancelación de tu cuenta en cualquier momento escribiendo a soporte@necto.co o desde nuestros canales de ayuda. Al cerrar la cuenta se desactiva el acceso y tus datos se eliminan o anonimizan según nuestra Política de Privacidad, salvo los registros exigidos por ley.",
    keywords: ["cerrar", "cancelar", "eliminar", "cuenta", "baja"],
    linkTo: { label: "Ver Política de Privacidad", to: "/privacidad" },
  },

  // 2. Negocios y espacios
  {
    id: "create-business",
    categorySlug: "negocios-y-espacios",
    group: "Creación y configuración",
    question: "¿Cómo creo y configuro un nuevo negocio?",
    excerpt: "Usa el asistente de 3 pasos: Identidad, Módulos y Jefe de negocio.",
    answer:
      "Desde el workspace haz clic en Crear negocio para abrir el asistente guiado de 3 pasos: Identidad (datos fiscales, contacto, categoría, moneda y zona horaria), Módulos activos y Jefe de negocio. Al guardar, el espacio queda listo de inmediato en tu directorio.",
    keywords: ["crear", "nuevo", "negocio", "asistente", "identidad", "moneda", "workspace"],
  },
  {
    id: "edit-business",
    categorySlug: "negocios-y-espacios",
    group: "Creación y configuración",
    question: "¿Cómo edito los datos o módulos de un negocio existente?",
    excerpt: "Actualiza identidad, moneda, módulos habilitados o administrador desde la ficha.",
    answer:
      "Abre la ficha completa del negocio y selecciona Editar configuración, o utiliza el selector superior de negocios. El asistente conserva el identificador del negocio y te permite modificar datos generales, activar o desactivar módulos y actualizar al administrador.",
    keywords: ["editar", "modificar", "configuracion", "modulos", "selector", "negocio"],
  },
  {
    id: "pause-resume-business",
    categorySlug: "negocios-y-espacios",
    group: "Estado y reportes",
    question: "¿Qué sucede cuando pauso o reanudo un negocio?",
    excerpt: "El acceso del administrador se bloquea temporalmente sin perder configuraciones.",
    answer:
      "Al pausar un negocio desde su ficha completa, la sesión de su administrador queda bloqueada de forma temporal conservando toda la configuración y módulos. Cuando vuelves a reanudarlo, el acceso se restablece al instante en el directorio y el selector.",
    keywords: ["pausar", "reanudar", "suspender", "bloquear", "estado", "activo"],
  },
  {
    id: "export-csv",
    categorySlug: "negocios-y-espacios",
    group: "Estado y reportes",
    question: "¿Cómo exporto el listado de mis negocios a CSV?",
    excerpt: "Descarga un archivo CSV respetando la búsqueda y filtros activos.",
    answer:
      "En el encabezado del directorio haz clic en Exportar CSV. El archivo se genera directamente desde el servidor respetando el texto buscado y los filtros de industria o estado que tengas aplicados en ese momento.",
    keywords: ["exportar", "csv", "excel", "descargar", "reporte", "listado"],
  },

  // 3. Accesos OTP y equipo
  {
    id: "otp-admin-access",
    categorySlug: "accesos-y-equipo",
    group: "Administradores y OTP",
    question: "¿Cómo funciona el ingreso con código OTP para administradores?",
    excerpt: "Acceso seguro por correo electrónico sin necesidad de recordar contraseñas.",
    answer:
      "Al asignar un administrador con su nombre y correo electrónico, Necto envía una invitación con un código OTP de un solo uso para ingresar sin contraseña. Si luego cambias el correo del administrador al editar el negocio, la persona anterior pierde el acceso y la nueva recibe su invitación.",
    keywords: ["otp", "administrador", "jefe", "invitacion", "correo", "contrasena", "login"],
  },
  {
    id: "resend-otp",
    categorySlug: "accesos-y-equipo",
    group: "Administradores y OTP",
    question: "¿Cómo reenvío una invitación si el código no llegó?",
    excerpt: "Consulta el estado del envío en la pestaña Equipo y reenvía tras 60 segundos.",
    answer:
      "Abre la ficha completa del negocio y entra a la pestaña Equipo. Allí puedes verificar el estado del envío y pulsar Reenviar invitación respetando el tiempo de espera de 60 segundos entre solicitudes. Verifica también la carpeta de correo no deseado.",
    keywords: ["reenviar", "invitacion", "codigo", "correo", "no llega", "espera"],
  },
  {
    id: "temporary-code",
    categorySlug: "accesos-y-equipo",
    group: "Códigos temporales",
    question: "¿Cómo genero un código temporal manual de 10 minutos?",
    excerpt: "Emite un acceso provisional de un solo uso desde la pestaña Equipo.",
    answer:
      "Dentro de la ficha completa del negocio, ve a la pestaña Equipo y selecciona Generar código temporal. El código tiene una vigencia de 10 minutos, se muestra una sola vez con el botón Copiar código y reemplaza cualquier código temporal anterior.",
    keywords: ["temporal", "10", "minutos", "manual", "provisional", "copiar", "codigo"],
  },

  // 4. Módulo de Pedidos
  {
    id: "orders-setup-overview",
    categorySlug: "modulo-pedidos",
    group: "Configuración inicial",
    question: "¿Qué pasos incluye la configuración del módulo de Pedidos?",
    excerpt: "Perfil, modalidades de entrega, logística, pagos, políticas, SLA y operadores.",
    answer:
      "Desde Ajustes de Pedidos configuras el perfil operativo del negocio, las modalidades habilitadas (domicilio, retiro o consumo en punto), la logística y cobertura, los medios de pago y políticas, los tiempos objetivo (SLA) y los operadores asignados a cada etapa.",
    keywords: ["pedidos", "configurar", "perfil", "modalidades", "logistica", "pagos", "sla"],
  },
  {
    id: "orders-shortcuts",
    categorySlug: "modulo-pedidos",
    group: "Navegación operativa",
    question: "¿Cómo cambio de negocio o vuelvo a los ajustes desde Pedidos?",
    excerpt: "Usa los atajos Negocios y Ajustes disponibles en la barra lateral.",
    answer:
      "En la barra lateral del espacio operativo de Pedidos cuentas con el atajo Negocios para regresar al selector de espacios y, si tienes rol de administrador, el atajo Ajustes en la parte inferior para volver directamente a la configuración de Pedidos.",
    keywords: ["atajo", "barra lateral", "negocios", "ajustes", "cambiar", "pedidos"],
  },
  {
    id: "orders-operators",
    categorySlug: "modulo-pedidos",
    group: "Equipo operativo",
    question: "¿Cómo autorizo operadores por etapa en Pedidos?",
    excerpt: "Asigna permisos específicos para recepción, preparación o despacho.",
    answer:
      "En la sección de operadores dentro de Ajustes de Pedidos puedes vincular a cada miembro de tu equipo a la etapa correspondiente. Así cada operador accede únicamente a su vista de trabajo asignada.",
    keywords: ["operadores", "etapa", "equipo", "permisos", "despacho", "pedidos"],
  },

  // 5. Módulo de Turnos
  {
    id: "turnos-queues",
    categorySlug: "modulo-turnos",
    group: "Filas y reglas",
    question: "¿Cómo creo filas y reglas de atención en Turnos?",
    excerpt: "Define prefijos, prioridades y horarios desde Ajustes de Turnos.",
    answer:
      "Ingresa a Ajustes de Turnos para crear cada fila de atención con su nombre, prefijo y reglas de prioridad (por ejemplo atención preferencial o límites diarios). Puedes ajustar el esquema cuando tu operación lo necesite.",
    keywords: ["turnos", "filas", "reglas", "prioridad", "horarios", "ajustes"],
  },
  {
    id: "turnos-operators",
    categorySlug: "modulo-turnos",
    group: "Operadores y navegación",
    question: "¿Cómo asigno operadores y accedo a los ajustes en Turnos?",
    excerpt: "Vincula operadores por fila y navega con los atajos Negocios y Ajustes.",
    answer:
      "Desde la configuración de Turnos asignas los operadores habilitados para cada fila. Durante la operación puedes usar los atajos Negocios y Ajustes en la barra lateral para cambiar de negocio o volver a la configuración de Turnos.",
    keywords: ["operadores", "turnos", "barra lateral", "ajustes", "negocios"],
  },

  // 6. Legal y privacidad
  {
    id: "legal-documents",
    categorySlug: "legal-y-privacidad",
    group: "Documentos y PDF",
    question: "¿Dónde consulto o descargo los Términos, Privacidad y Cookies?",
    excerpt: "Accede al Centro legal para leer en línea, imprimir o descargar en formato PDF A4.",
    answer:
      "Todos los documentos oficiales están publicados en el Centro legal (/terminos, /privacidad y /cookies). Desde cualquiera de esas rutas puedes cambiar entre documentos, usar las opciones de accesibilidad o descargar una copia completa en PDF.",
    keywords: ["terminos", "privacidad", "cookies", "pdf", "descargar", "imprimir", "legal"],
    linkTo: { label: "Ir a Términos y Condiciones", to: "/terminos" },
  },
  {
    id: "data-rights",
    categorySlug: "legal-y-privacidad",
    group: "Protección de datos (Ley 1581)",
    question: "¿Cómo ejerzo mis derechos sobre mis datos personales?",
    excerpt: "Conoce, actualiza, rectifica o suprime tus datos según la Ley 1581 de 2012.",
    answer:
      "Puedes solicitar acceso, actualización, rectificación o supresión de tus datos desde la configuración de tu perfil o escribiéndonos por los canales de ayuda. Conforme a la Ley 1581 de 2012, atendemos consultas en hasta 10 días hábiles y reclamos en hasta 15 días hábiles.",
    keywords: ["ley 1581", "habeas data", "derechos", "sic", "datos personales", "privacidad"],
    linkTo: { label: "Leer Política de Privacidad", to: "/privacidad" },
  },
  {
    id: "cookie-preferences",
    categorySlug: "legal-y-privacidad",
    group: "Cookies",
    question: "¿Qué cookies usa Necto y cómo puedo cambiarlas?",
    excerpt: "Solo usamos cookies esenciales y preferencias opcionales, sin publicidad ni rastreo.",
    answer:
      "Necto únicamente utiliza cookies esenciales para mantener tu sesión y, de forma opcional, cookies de preferencias para recordar tu tema visual. No instalamos publicidad ni analítica de terceros. Puedes modificar tu elección en cualquier momento desde el botón Configurar cookies en /cookies.",
    keywords: ["cookies", "preferencias", "esenciales", "configurar", "rastreo"],
    linkTo: { label: "Configurar en Política de Cookies", to: "/cookies" },
  },
];

export const HELP_GUIDES: readonly HelpGuideTrack[] = [
  {
    id: "primeros-pasos",
    title: "Primeros pasos",
    badge: "Base",
    summary: "Crea tu negocio, define identidad y asigna al administrador con acceso OTP.",
    duration: "3 min",
    steps: [
      {
        title: "Crea tu negocio desde el workspace",
        detail:
          "En el directorio principal haz clic en Crear negocio para abrir el asistente de 3 pasos: Identidad, Módulos y Jefe de negocio.",
      },
      {
        title: "Activa solo los módulos que usas",
        detail:
          "Selecciona los módulos habilitados para esa sede o marca (por ejemplo Pedidos o Turnos). Puedes ajustarlos después en cualquier momento.",
      },
      {
        title: "Invita al administrador sin contraseñas",
        detail:
          "Registra el nombre y correo del administrador. Necto envía un código OTP de un solo uso para que ingrese de forma segura.",
      },
      {
        title: "Cambia de negocio o pausa cuando lo necesites",
        detail:
          "Usa el selector de negocios para pasar entre espacios y la ficha del negocio para pausar accesos o generar códigos temporales de 10 minutos.",
      },
    ],
  },
  {
    id: "pedidos",
    title: "Módulo de Pedidos",
    badge: "Operación",
    summary: "Configura catálogo, modalidades de entrega, pagos, SLA y equipo operativo.",
    duration: "4 min",
    steps: [
      {
        title: "Define el perfil y las modalidades",
        detail:
          "Desde Ajustes de Pedidos establece si atiendes domicilio, retiro en tienda o consumo en punto, junto con horarios y cobertura.",
      },
      {
        title: "Organiza tu catálogo y precios",
        detail:
          "Carga tus productos por categoría, ajusta disponibilidad y publica cambios para mantener sincronizada tu operación.",
      },
      {
        title: "Configura logística, pagos y tiempos (SLA)",
        detail:
          "Establece los medios de pago aceptados, reglas de despacho y tiempos objetivo de preparación para alertar demoras a tiempo.",
      },
      {
        title: "Asigna operadores por etapa",
        detail:
          "Autoriza a los integrantes de tu equipo según la etapa que atienden para que cada persona vea exactamente su flujo de trabajo.",
      },
    ],
  },
  {
    id: "turnos",
    title: "Módulo de Turnos",
    badge: "Atención",
    summary: "Estructura filas, reglas de llamado y operadores para ordenar la atención en sala.",
    duration: "3 min",
    steps: [
      {
        title: "Crea tus filas de atención",
        detail:
          "Desde Ajustes de Turnos define cada fila (caja, asesoría, entregas o atención preferencial) con su prefijo e identificación clara.",
      },
      {
        title: "Establece reglas de prioridad y horario",
        detail:
          "Configura límites diarios, prioridad para atención preferencial y comportamiento fuera del horario laboral.",
      },
      {
        title: "Asigna operadores a los módulos de atención",
        detail:
          "Vincula cada operador a las filas que puede atender para que acceda directamente desde su vista operativa.",
      },
    ],
  },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function getHelpCategoryBySlug(slug: string | undefined): HelpCategoryInfo | undefined {
  if (!slug) return undefined;
  return HELP_CATEGORIES.find((cat) => cat.slug === slug);
}

export function getArticlesByCategory(slug: HelpCategorySlug): HelpFaqArticle[] {
  return HELP_ARTICLES.filter((article) => article.categorySlug === slug);
}

export function groupArticlesBySection(
  articles: readonly HelpFaqArticle[],
): Array<{ group: string; items: HelpFaqArticle[] }> {
  const map = new Map<string, HelpFaqArticle[]>();
  for (const article of articles) {
    const existing = map.get(article.group);
    if (existing) {
      existing.push(article);
    } else {
      map.set(article.group, [article]);
    }
  }
  return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
}

export function searchHelpArticles(
  query: string,
  categorySlug: HelpCategorySlug | null = null,
): HelpFaqArticle[] {
  const normalizedQuery = normalizeText(query);
  const tokens = normalizedQuery.split(/[^a-z0-9]+/).filter((token) => token.length >= 2);

  return HELP_ARTICLES.filter((article) => {
    if (categorySlug && article.categorySlug !== categorySlug) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const categoryTitle = getHelpCategoryBySlug(article.categorySlug)?.title ?? "";
    const haystack = normalizeText(
      `${article.question} ${article.excerpt} ${article.answer} ${article.group} ${categoryTitle} ${article.keywords.join(" ")}`,
    );

    if (haystack.includes(normalizedQuery)) {
      return true;
    }

    if (tokens.length > 0) {
      return tokens.every((token) => haystack.includes(token));
    }

    return false;
  });
}
