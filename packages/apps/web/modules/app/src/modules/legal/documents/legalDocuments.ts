import type { LegalDocumentId } from "../paths";

export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "definitions"; items: { term: string; description: string }[] };

export interface LegalDocument {
  id: LegalDocumentId;
  title: string;
  summary: string;
  version: string;
  effectiveDate: string;
  sections: { id: string; title: string; blocks: LegalBlock[] }[];
}

export const legalDocuments: LegalDocument[] = [
  {
    id: "terms",
    title: "Términos y Condiciones",
    summary: "Las reglas del servicio: qué te ofrecemos, qué esperamos de ti y cómo resolvemos los desacuerdos.",
    version: "1.1 (propuesta)",
    effectiveDate: "28 de diciembre de 2026",
    sections: [
      {
        id: "que-es-necto",
        title: "1. Qué es Necto e identificación del servicio",
        blocks: [
          {
            kind: "p",
            text: "Necto es una plataforma tecnológica operada en Colombia para gestionar un negocio: te permite dar de alta tu organización, configurar módulos como pedidos, catálogo o turnos y operar la atención y el despacho de tus productos o servicios."
          },
          {
            kind: "p",
            text: "Necto es únicamente la herramienta tecnológica. El negocio, sus productos, sus precios, su facturación y la relación con sus clientes son exclusivamente tuyos: nosotros no vendemos tus productos, no actuamos como intermediarios financieros ni intervenimos en tus contratos con clientes finales."
          },
          {
            kind: "p",
            text: "Los datos registrales definitivos de razón social, NIT y domicilio legal del titular de Necto se incorporarán en este encabezado antes de habilitar planes de pago o suscripciones comerciales. Al usar la plataforma aceptas estos términos junto con la Política de Privacidad y la Política de Cookies."
          }
        ]
      },
      {
        id: "capacidad-y-cuenta",
        title: "2. Capacidad legal, representación y cuenta",
        blocks: [
          {
            kind: "p",
            text: "Nuestros servicios están dirigidos únicamente a personas mayores de edad con capacidad legal para contratar y obligarse. Si registras o administras un negocio o persona jurídica, declaras contar con facultades suficientes para representarla y obligarla en estos términos."
          },
          {
            kind: "p",
            text: "Para crear tu cuenta debes elegir un nombre de usuario y una contraseña, verificar tu correo electrónico y aceptar estos términos. Los datos que proporciones deben ser verídicos. Eres responsable de mantener esa información actualizada y de resguardar tu contraseña."
          },
          {
            kind: "p",
            text: "Cada persona que acceda debe hacerlo con su propia credencial: no compartas el acceso. Si detectas un uso no autorizado de tu cuenta, avísanos de inmediato para desactivar el acceso."
          }
        ]
      },
      {
        id: "uso-aceptable-y-fraude",
        title: "3. Uso aceptable, prevención de fraude y autoridades",
        blocks: [
          {
            kind: "p",
            text: "Al usar Necto te comprometes a actuar de buena fe y a no:"
          },
          {
            kind: "list",
            items: [
              "Usar la plataforma para actividades ilegales o para ofrecer productos o servicios prohibidos por la legislación colombiana.",
              "Publicar información falsa, publicidad engañosa o promesas que no correspondan con los productos o servicios que entregas.",
              "Enviar mensajes no solicitados a personas que no dieron su consentimiento.",
              "Intentar acceder a datos de otros negocios, cuentas o personas.",
              "Interferir con el funcionamiento del servicio, vulnerar su seguridad o sobrecargarlo deliberadamente.",
              "Suplantar la identidad de otra persona o empresa, o registrar documentos falsos."
            ]
          },
          {
            kind: "p",
            text: "Ante sospecha de fraude, suplantación, incumplimiento grave o actividad ilícita, Necto podrá suspender preventivamente la cuenta, solicitar verificación de identidad o soportes del negocio y, cuando la ley lo exija (incluida la Ley 1273 de 2009 sobre delitos informáticos), reportar y colaborar con las autoridades competentes. Cuando sea posible, te avisaremos y explicaremos el motivo."
          }
        ]
      },
      {
        id: "contenido-y-propiedad-intelectual",
        title: "4. Tu contenido y propiedad intelectual de Necto",
        blocks: [
          {
            kind: "p",
            text: "El catálogo, los precios, las imágenes, los datos de clientes y los mensajes que cargues siguen siendo tuyos. Sólo necesitamos permiso para alojarlos, procesarlos y mostrarlos mientras uses la plataforma, que es lo mínimo para prestarte el servicio."
          },
          {
            kind: "p",
            text: "Eres responsable de contar con los derechos sobre el contenido que subes y de cumplir la normativa aplicable sobre protección de datos de tus clientes, en línea con lo descrito en nuestra Política de Privacidad."
          },
          {
            kind: "p",
            text: "El software, el código fuente, el diseño, las interfaces, las marcas, los logotipos y la documentación de Necto son propiedad exclusiva de Necto o de sus licenciantes. Queda prohibido copiar, reproducir, distribuir, descompilar o aplicar ingeniería inversa sobre cualquier parte de la plataforma sin autorización previa y escrita."
          }
        ]
      },
      {
        id: "disponibilidad-y-cambios",
        title: "5. Disponibilidad, cambios y módulos futuros",
        blocks: [
          {
            kind: "p",
            text: "Trabajamos para que el servicio esté disponible de forma continua, pero no podemos garantizar que no habrá interrupciones: existen mantenimientos, actualizaciones y fallos de terceros que no controlamos."
          },
          {
            kind: "p",
            text: "Podemos añadir, ajustar o retirar funciones. Si un cambio afecta de forma sustancial lo que ya usas, te lo avisaremos con antelación razonable. Cuando se habiliten suscripciones, pagos o programas comerciales específicos, se regirán además por las condiciones vigentes publicadas al momento de su activación."
          }
        ]
      },
      {
        id: "responsabilidad-e-indemnidad",
        title: "6. Relación independiente, límite de responsabilidad e indemnidad",
        blocks: [
          {
            kind: "p",
            text: "El uso de Necto constituye únicamente una prestación de herramienta tecnológica y no crea relación laboral, sociedad, agencia, mandato ni representación comercial entre tú y Necto."
          },
          {
            kind: "p",
            text: "Necto se ofrece tal como está. No respondemos por lucro cesante, pérdida de datos derivada de un uso inadecuado, ni por decisiones de negocio que tomes a partir de la información que muestra la plataforma. Nada en estos términos excluye responsabilidades que la ley no permita excluir."
          },
          {
            kind: "p",
            text: "Como titular de tu negocio, respondes de forma exclusiva frente a tus clientes finales y autoridades por tus productos, entregas, facturación, obligaciones tributarias, publicidad, garantías y derecho de retracto conforme a la Ley 1480 de 2011 cuando aplique, comprometiéndote a mantener indemne a Necto frente a reclamos o sanciones originados en tu operación."
          }
        ]
      },
      {
        id: "terminacion-cuenta",
        title: "7. Terminación y cancelación de la cuenta",
        blocks: [
          {
            kind: "p",
            text: "Puedes solicitar el cierre o cancelación de tu cuenta en cualquier momento a través de la configuración disponible o los canales de soporte de Necto. Al cerrarse la cuenta, se desactivará el acceso y tus datos se eliminarán o anonimizarán conforme a nuestra Política de Privacidad, salvo aquellos que debamos conservar por obligación legal."
          },
          {
            kind: "p",
            text: "Necto también podrá dar por terminada la prestación del servicio ante incumplimientos graves, fraude o uso ilícito de la plataforma."
          }
        ]
      },
      {
        id: "cambios-en-los-terminos",
        title: "8. Cambios en estos términos",
        blocks: [
          {
            kind: "p",
            text: "Cuando actualicemos estos términos, cambiaremos la versión y la fecha de entrada en vigor que aparecen al inicio de esta página. Si el cambio es relevante, te lo comunicaremos por los medios de contacto registrados en tu cuenta."
          },
          {
            kind: "p",
            text: "Seguir usando Necto después de la entrada en vigor implica la aceptación de la versión actualizada. Las comunicaciones informales por redes sociales o mensajería no modifican estos términos."
          }
        ]
      },
      {
        id: "ley-aplicable-y-divisibilidad",
        title: "9. Ley aplicable, jurisdicción y nulidad parcial",
        blocks: [
          {
            kind: "p",
            text: "Estos Términos y Condiciones se rigen por las leyes de la República de Colombia, en particular el Código de Comercio, el Código Civil y las normas aplicables de comercio electrónico y protección de datos. Cualquier controversia se someterá a los jueces y autoridades competentes en Colombia."
          },
          {
            kind: "p",
            text: "Si alguna disposición de estos términos llegara a declararse inválida, ilegal o inaplicable, ello no afectará la validez y vigencia del resto del documento."
          }
        ]
      },
      {
        id: "contacto",
        title: "10. Contacto y documentos relacionados",
        blocks: [
          {
            kind: "p",
            text: "Para cualquier duda sobre estos términos, escríbenos desde el centro de ayuda. Intentamos responder en un plazo máximo de dos días hábiles."
          },
          {
            kind: "p",
            text: "Este documento se complementa con la Política de Privacidad y la Política de Cookies, que forman parte integral del marco legal de Necto."
          }
        ]
      }
    ]
  },
  {
    id: "privacy",
    title: "Política de Privacidad",
    summary: "Qué datos tratamos, para qué los usamos, con quién los compartimos y cómo puedes ejercer tus derechos.",
    version: "1.1 (propuesta)",
    effectiveDate: "28 de diciembre de 2026",
    sections: [
      {
        id: "responsable",
        title: "1. Quién trata tus datos y marco legal",
        blocks: [
          {
            kind: "p",
            text: "El responsable del tratamiento de los datos de tu cuenta es Necto, en cumplimiento de los artículos 15 y 20 de la Constitución Política de Colombia, la Ley Estatutaria 1581 de 2012, el Decreto 1377 de 2013 y el Decreto 1074 de 2015."
          },
          {
            kind: "p",
            text: "Los datos de tus clientes que cargas en la plataforma los tratas tú como responsable: Necto actúa como encargado del tratamiento, guardándolos y procesándolos siguiendo tus instrucciones y únicamente para prestarte el servicio descrito en los Términos y Condiciones."
          }
        ]
      },
      {
        id: "datos-que-tratamos",
        title: "2. Qué datos tratamos",
        blocks: [
          {
            kind: "p",
            text: "Para darte el servicio tratamos:"
          },
          {
            kind: "definitions",
            items: [
              {
                term: "Datos de la cuenta",
                description: "Nombre de usuario, correo electrónico, contraseña (guardada siempre con hash, nunca en claro) y fecha de aceptación de los términos. El teléfono personal y la respuesta a la encuesta de bienvenida son opcionales. Si ya facilitaste tu tipo y número de documento, estos datos forman parte de tu cuenta."
              },
              {
                term: "Datos del negocio",
                description: "Nombre de la organización, tipo de negocio, país, moneda, datos fiscales y de contacto del negocio. La línea comercial de WhatsApp se autoriza por separado."
              },
              {
                term: "Datos operativos",
                description: "Catálogo, precios, existencias, pedidos, turnos, citas, datos de contacto de los clientes y movimientos que registres en la plataforma."
              },
              {
                term: "Mensajes de tus clientes",
                description: "Cuando conectas un canal, el contenido de las conversaciones que tus clientes intercambian contigo."
              },
              {
                term: "Datos técnicos",
                description: "Dirección IP, tipo de dispositivo y navegador, registros de uso y preferencias técnicas descritas en nuestra Política de Cookies, necesarios para operar y proteger el servicio."
              }
            ]
          }
        ]
      },
      {
        id: "para-que",
        title: "3. Para qué los usamos",
        blocks: [
          {
            kind: "list",
            items: [
              "Prestarte el servicio, verificar tu identidad y mantener tu cuenta operativa.",
              "Mostrarte la información de tu negocio y generar tus reportes.",
              "Atender tus solicitudes de soporte, peticiones, consultas y reclamos.",
              "Detectar y prevenir fraude, suplantación, abuso o accesos no autorizados.",
              "Cumplir obligaciones legales o requerimientos de autoridades competentes cuando corresponda."
            ]
          },
          {
            kind: "p",
            text: "No usamos los datos de tus clientes para fines propios, ni los vendemos ni cedemos a terceros con fines publicitarios."
          }
        ]
      },
      {
        id: "base-legal",
        title: "4. Autorización y base legal",
        blocks: [
          {
            kind: "p",
            text: "Tratamos los datos con base en tu autorización previa, expresa e informada, porque son necesarios para ejecutar el contrato de los Términos y Condiciones, por interés legítimo en proteger la seguridad de la plataforma o por mandato legal. Puedes revocar tu autorización o solicitar la supresión cuando no exista un deber legal o contractual que exija conservarlos."
          }
        ]
      },
      {
        id: "con-quien-compartimos",
        title: "5. Con quién compartimos (transmisión y transferencia)",
        blocks: [
          {
            kind: "p",
            text: "Compartimos lo mínimo indispensable con proveedores que actúan como encargados dentro o fuera de Colombia: infraestructura en la nube, envío de correos transaccionales y las plataformas de mensajería que tú decidas conectar. Estos proveedores sólo acceden a los datos para prestar su servicio bajo obligaciones de seguridad y confidencialidad, nunca para fines propios."
          },
          {
            kind: "p",
            text: "Si conectas un canal externo como WhatsApp Business, la conversación se rige también por las condiciones de esa plataforma. Te recomendamos revisarlas: son terceros independientes de Necto. Para conocer el detalle técnico sobre cookies y almacenamiento local en tu navegador, consulta nuestra Política de Cookies."
          }
        ]
      },
      {
        id: "conservacion",
        title: "6. Cuánto tiempo los guardamos",
        blocks: [
          {
            kind: "p",
            text: "Conservamos los datos mientras tu cuenta esté activa y subsista la finalidad del tratamiento. Si la cierras, los eliminamos o los anonimizamos en un plazo razonable, salvo aquello que debamos conservar para cumplir una obligación legal o atender una reclamación en curso."
          }
        ]
      },
      {
        id: "tus-derechos",
        title: "7. Tus derechos y plazos de atención (Hábeas Data)",
        blocks: [
          {
            kind: "p",
            text: "Como titular de los datos personales puedes ejercer gratuitamente en cualquier momento los derechos previstos en la Ley 1581 de 2012:"
          },
          {
            kind: "definitions",
            items: [
              {
                term: "Conocer y acceder",
                description: "Saber qué datos tuyos tratamos, el uso que se les da y obtener copia o prueba de la autorización otorgada."
              },
              {
                term: "Actualizar y rectificar",
                description: "Corregir datos parciales, inexactos, incompletos o desactualizados."
              },
              {
                term: "Supresión y revocatoria",
                description: "Solicitar la eliminación de tus datos o revocar la autorización cuando proceda legalmente."
              },
              {
                term: "Oposición y portabilidad",
                description: "Oponerte a un tratamiento específico o solicitar tus datos en un formato estructurado."
              },
              {
                term: "Queja ante la autoridad",
                description: "Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) por infracciones a la ley, una vez agotado el trámite de consulta o reclamo directo ante Necto."
              }
            ]
          },
          {
            kind: "p",
            text: "Puedes ejercer estos derechos desde la configuración de tu perfil o escribiéndonos a través del centro de ayuda y soporte de Necto. Las consultas se responden en un plazo máximo de diez (10) días hábiles (prorrogables hasta por cinco días hábiles adicionales avisando el motivo), y los reclamos en un plazo máximo de quince (15) días hábiles (prorrogables hasta por ocho días hábiles adicionales conforme a los artículos 14 y 15 de la Ley 1581 de 2012)."
          }
        ]
      },
      {
        id: "seguridad",
        title: "8. Seguridad",
        blocks: [
          {
            kind: "p",
            text: "Aplicamos medidas técnicas y organizativas para proteger la información: cifrado en tránsito, contraseñas con hash, control de acceso por roles y registro de actividad. Ningún sistema es infalible; si detectamos un incidente de seguridad que comprometa tus datos, te lo comunicaremos y notificaremos a la autoridad de protección de datos cuando corresponda."
          }
        ]
      },
      {
        id: "menores",
        title: "9. Menores de edad",
        blocks: [
          {
            kind: "p",
            text: "Necto es una herramienta para operar negocios y no está dirigida a menores de edad. No creamos cuentas a sabiendas de que pertenecen a un menor."
          }
        ]
      },
      {
        id: "cambios-privacidad",
        title: "10. Cambios en esta política",
        blocks: [
          {
            kind: "p",
            text: "Cuando actualicemos la política cambiaremos la versión y la fecha que aparecen al inicio. Si el cambio afecta de forma sustancial al tratamiento, te avisaremos antes de que entre en vigor."
          }
        ]
      }
    ]
  },
  {
    id: "cookies",
    title: "Política de Cookies",
    summary: "Usamos lo mínimo para que la sesión funcione. Aquí está exactamente qué guardamos y por qué.",
    version: "1.0",
    effectiveDate: "14 de septiembre de 2026",
    sections: [
      {
        id: "que-son",
        title: "1. Qué son y qué usamos",
        blocks: [
          {
            kind: "p",
            text: "Una cookie es un pequeño archivo que el navegador guarda por indicación de una web. Necto las usa para recordar quién eres mientras navegas y para no volver a preguntarte cosas que ya decidiste."
          },
          {
            kind: "p",
            text: "Además de cookies usamos almacenamiento local del navegador, que cumple una función parecida: guardar preferencias en tu propio dispositivo. A efectos de esta política tratamos ambos igual. Esta política hace parte del marco legal junto con los Términos y Condiciones y la Política de Privacidad."
          }
        ]
      },
      {
        id: "que-guardamos",
        title: "2. Qué guardamos",
        blocks: [
          {
            kind: "p",
            text: "Sólo usamos categorías necesarias y funcionales. No usamos cookies publicitarias ni de perfilado: Necto no vende espacios ni sigue tu navegación por otras webs."
          },
          {
            kind: "definitions",
            items: [
              {
                term: "Sesión",
                description: "Mantienen tu cuenta identificada mientras usas la plataforma. Sin ellas no podrías iniciar sesión. Son estrictamente necesarias."
              },
              {
                term: "Preferencias",
                description: "Recuerdan ajustes que elegiste, como el tema claro u oscuro o si el menú lateral está expandido."
              },
              {
                term: "Consentimiento",
                description: "Guardan que ya te hemos mostrado el aviso de cookies y qué decidiste, para no repetírtelo en cada visita."
              },
              {
                term: "Funcionamiento",
                description: "Sostienen el funcionamiento de la aplicación que estás usando, por ejemplo para no perder un formulario a medio completar."
              }
            ]
          }
        ]
      },
      {
        id: "terceros",
        title: "3. Cookies de terceros",
        blocks: [
          {
            kind: "p",
            text: "Necto no instala cookies publicitarias ni analíticas de terceros. Si en el futuro incorporamos una herramienta de medición, sólo se activará después de que la aceptes de forma explícita, y actualizaremos esta página y el aviso antes de hacerlo."
          }
        ]
      },
      {
        id: "como-controlarlas",
        title: "4. Cómo controlarlas",
        blocks: [
          {
            kind: "p",
            text: "Puedes decidir sobre las cookies desde el aviso que aparece al ingresar o mediante el botón «Configurar cookies» de esta página, y cambiar de opinión cuando quieras. También puedes borrarlas o bloquearlas desde la configuración de tu navegador."
          },
          {
            kind: "p",
            text: "Ten en cuenta que si bloqueas las cookies necesarias la sesión no podrá mantenerse y no podrás usar la plataforma. Las de preferencias y consentimiento no son imprescindibles: si las borras, simplemente volveremos a preguntarte. Para conocer cómo ejercemos y protegemos tus derechos sobre datos personales, consulta la Política de Privacidad."
          }
        ]
      },
      {
        id: "cambios-cookies",
        title: "5. Cambios en esta política",
        blocks: [
          {
            kind: "p",
            text: "Si añadimos o retiramos cookies, actualizaremos esta página, subiremos la versión y volveremos a pedirte el consentimiento cuando el cambio lo requiera."
          }
        ]
      }
    ]
  }
];
