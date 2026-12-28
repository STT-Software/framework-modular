/**
 * Public door of the businesses module: the only file other code may import from it.
 *
 * - `BusinessesModule`: so the application can register it, and so other modules that import it get the
 *   two contracts below.
 * - `BusinessDirectory`: look a business up (any owner, or only the owner's), as a safe view.
 * - `BusinessModuleAccess`: ask whether a business has a functionality enabled. A module that serves a
 *   functionality (reservas, turnos...) must check this on the server; hiding the option in the UI is not authorization.
 * - `BossAssigned`: published when a boss is assigned (business created or boss replaced).
 * - `BusinessDeleted`: published when a business is soft deleted (its document stays, marked with `deletedAt`).
 * - `AdministeredBusinessProfiles`: what the administrator of a business may read and correct of it (contact data and
 *   category), always on the owner's business document. It cannot touch modules, boss, status, currency or time zone.
 * - `BusinessContactDto` / `BusinessCategoryDto`: the validation of those fields, so the owner's form and the administrator's
 *   form accept exactly the same values. `BUSINESS_MODULES` / `BUSINESS_CATEGORIES`: the catalog (names shown to people).
 *
 * Never the repository, the schema or the controller of `businesses`.
 */
export { BusinessesModule } from './businesses.module';
export { BusinessCustomerDirectory } from './domain/business-customer-directory';
export {
  BusinessSupportOperations,
  type BusinessSupportChange,
  type BusinessSupportOperation,
  type BusinessSupportReceipt,
  type BusinessSupportSnapshot,
} from './domain/business-support-operations';
export { BusinessDirectory, BusinessModuleAccess, type BusinessAccessView } from './domain/business-directory';
export { BossAssigned, BusinessDeleted } from './domain/events';
export type { BusinessModuleId } from './domain/catalog';
export type { BusinessStatus } from './domain/business';
export {
  AdministeredBusinessProfiles,
  type AdministeredBusinessProfile,
  type CategoryChange,
  type ContactChange,
} from './domain/business-profile-editing';
export { BusinessContactDto, BusinessCategoryDto } from './api/dto/profile-fields.dto';
export { BUSINESS_MODULES, isBusinessModuleAvailable, BUSINESS_CATEGORIES, type BusinessCategoryId } from './domain/catalog';
