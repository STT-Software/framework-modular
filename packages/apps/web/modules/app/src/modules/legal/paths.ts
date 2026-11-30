export const LEGAL_PATHS = {
  terms: "/terminos",
  privacy: "/privacidad",
  cookies: "/cookies",
} as const;

export type LegalDocumentId = keyof typeof LEGAL_PATHS;

export const LEGAL_PDF_NAME = "necto-centro-legal-v1.0.pdf";
export const LEGAL_PDF_URL = `${import.meta.env.BASE_URL}legal/${LEGAL_PDF_NAME}`;
