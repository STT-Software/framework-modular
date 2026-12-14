/** Read-only account lookups for other modules. Persistence stays private to auth. */
export { AuthModule } from './auth.module';
export { SuperAdminDirectory, type SuperAdminIdentity } from './application/super-admin-directory';
export { SuperAdminCustomerDirectory } from './domain/super-admin-customer-directory';
