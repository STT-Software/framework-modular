import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { BusinessCustomerDirectory, type CustomerBusiness } from '../domain/business-customer-directory';
import { BUSINESS_CATEGORIES, BUSINESS_MODULES } from '../domain/catalog';
import { BusinessRecord } from './business.schema';

@Injectable()
export class MongoBusinessCustomerDirectory extends BusinessCustomerDirectory {
  constructor(@InjectModel(BusinessRecord.name) private readonly model: Model<BusinessRecord>) {
    super();
  }

  async listForOwners(ownerIds: readonly string[]): Promise<CustomerBusiness[]> {
    if (ownerIds.length === 0) return [];
    const businesses = await this.model.find(
      { ownerId: { $in: ownerIds }, deletedAt: null },
      { ownerId: 1, name: 1, category: 1, categoryOther: 1, modules: 1, status: 1 },
    ).sort({ createdAt: -1, _id: -1 }).lean().exec();
    return businesses.map(({ _id, ownerId, name, category, categoryOther, status, modules }) => ({
      id: _id.toHexString(),
      ownerId,
      name,
      category: categoryOther || BUSINESS_CATEGORIES.find((entry) => entry.id === category)?.name || category,
      active: status === 'active',
      modules: BUSINESS_MODULES.filter((entry) => modules?.includes(entry.id)).map(({ id, name }) => ({ id, name })),
    }));
  }
}
