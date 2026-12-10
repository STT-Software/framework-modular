import "./styles/businesses.css";
/**
 * Puerta pública del módulo businesses (frontend): lo único que se importa desde fuera.
 * No registra rutas propias: sus pantallas (directorio, crear y editar) se montan dentro del layout del workspace,
 * que importa de aquí el store, el asistente de 3 pasos, las tarjetas y la ficha.
 */
export { BusinessCard } from "./components/BusinessCard";
export { BusinessDetailDialog, type BusinessDetailTab } from "./components/BusinessDetailDialog";
export { BusinessWizard } from "./components/BusinessWizard";
export { businessesApi, BusinessesError } from "./api/businessesApi";
export { CATEGORIES, categoryLabel, initialsOf, moduleInfo } from "./catalog";
export { downloadBlob } from "./download";
export { businessErrorMessage } from "./errors";
export { OwnerBusinessButton } from "./components/OwnerBusinessButton";
export { isOwnerAdmin } from "./ownerAccess";
export { businessesStore, PAGE_SIZE, SWITCHER_PAGE_SIZE } from "./stores/businesses.store";
export type { Business, BusinessFilters, BusinessStatus, CategoryId, ModuleId } from "./types";
