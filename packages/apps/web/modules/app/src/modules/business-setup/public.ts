/** Opens the preparation guide within the administrator's existing setup space. */
export const whatsAppSetupPath = (businessId: string) =>
  `/business/setup/${encodeURIComponent(businessId)}?integration=whatsapp`;
