export interface CustomerBusinessModule {
  id: string;
  name: string;
}

export interface CustomerBusiness {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  active: boolean;
  modules: readonly CustomerBusinessModule[];
}

/** Live businesses and their assigned modules, without administrator or contact information. */
export abstract class BusinessCustomerDirectory {
  abstract listForOwners(ownerIds: readonly string[]): Promise<CustomerBusiness[]>;
}
