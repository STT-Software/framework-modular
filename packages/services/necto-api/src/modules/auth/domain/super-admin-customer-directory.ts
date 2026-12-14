export interface SuperAdminCustomer {
  id: string;
  username: string;
  email: string;
  createdAt: Date;
}

/** Account fields used by the internal customer directory. */
export abstract class SuperAdminCustomerDirectory {
  abstract list(): Promise<SuperAdminCustomer[]>;
}
