import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { SuperAdminCustomerDirectory, type SuperAdminCustomer } from '../domain/super-admin-customer-directory';
import { SuperAdminRecord } from './super-admin.schema';

@Injectable()
export class MongoSuperAdminCustomerDirectory extends SuperAdminCustomerDirectory {
  constructor(@InjectModel(SuperAdminRecord.name) private readonly model: Model<SuperAdminRecord>) {
    super();
  }

  async list(): Promise<SuperAdminCustomer[]> {
    const accounts = await this.model.find({}, { username: 1, email: 1, createdAt: 1 }).lean().exec();
    return accounts.map(({ _id, username, email, createdAt }) => ({
      id: _id.toHexString(), username, email, createdAt: createdAt ?? _id.getTimestamp(),
    }));
  }
}
