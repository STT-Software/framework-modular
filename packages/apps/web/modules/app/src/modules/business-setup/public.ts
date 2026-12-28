/** Settings are scoped to one business and use its administrator session. */
export const integrationsPath = (businessId: string) =>
  `/business/setup/${encodeURIComponent(businessId)}/integrations`;

export const whatsAppSetupPath = (businessId: string) => `${integrationsPath(businessId)}/whatsapp`;
