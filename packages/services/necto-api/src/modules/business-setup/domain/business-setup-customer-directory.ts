export interface CustomerSetupBusiness {
  id: string;
  modules: readonly { id: string }[];
}

export interface CustomerBusinessSetup {
  businessId: string;
  baseReady: boolean;
  readyModuleIds: readonly string[];
}

/** Read-only progress for the internal customer directory. */
export abstract class BusinessSetupCustomerDirectory {
  abstract listForBusinesses(businesses: readonly CustomerSetupBusiness[]): Promise<CustomerBusinessSetup[]>;
}
