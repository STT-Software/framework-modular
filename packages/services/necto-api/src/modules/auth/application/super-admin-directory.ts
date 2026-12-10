import { Injectable } from '@nestjs/common';
import { SuperAdminRepository } from '../domain/super-admin.repository';

export interface SuperAdminIdentity {
  id: string;
  username: string;
  email: string;
}

export abstract class SuperAdminDirectory {
  abstract findById(userId: string): Promise<SuperAdminIdentity | null>;
}

@Injectable()
export class AccountDirectory extends SuperAdminDirectory {
  constructor(private readonly accounts: SuperAdminRepository) { super(); }

  async findById(userId: string): Promise<SuperAdminIdentity | null> {
    const account = await this.accounts.findById(userId);
    return account && { id: account.id, username: account.username, email: account.email };
  }
}
