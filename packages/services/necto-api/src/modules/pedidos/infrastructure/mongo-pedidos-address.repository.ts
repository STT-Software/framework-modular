import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { PedidosCustomerAddress } from '../domain/order';
import { PedidosAddressRepository } from '../domain/pedidos-address.repository';
import { PedidosAddressRecord } from './pedidos-address.schema';

type LeanAddress = PedidosAddressRecord & { _id?: unknown };

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function toDomain(record: LeanAddress): PedidosCustomerAddress {
  return {
    id: record.id,
    businessId: record.businessId,
    phone: record.phone,
    normalizedPhone: record.normalizedPhone,
    customerName: record.customerName,
    address: {
      street: record.address.street,
      ...(record.address.neighborhood !== undefined ? { neighborhood: record.address.neighborhood } : {}),
      ...(record.address.reference !== undefined ? { reference: record.address.reference } : {}),
      ...(record.address.department !== undefined ? { department: record.address.department } : {}),
      ...(record.address.city !== undefined ? { city: record.address.city } : {}),
      ...(record.address.notes !== undefined ? { notes: record.address.notes } : {}),
    },
    normalizedStreet: record.normalizedStreet,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class MongoPedidosAddressRepository extends PedidosAddressRepository implements OnModuleInit {
  constructor(@InjectModel(PedidosAddressRecord.name) private readonly model: Model<PedidosAddressRecord>) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.model.init();
  }

  async findByBusinessId(businessId: string, normalizedPhone?: string): Promise<PedidosCustomerAddress[]> {
    const filter = normalizedPhone ? { businessId, normalizedPhone } : { businessId };
    const records = await this.model.find(filter).sort({ updatedAt: -1, id: -1 }).lean<LeanAddress[]>();
    return records.map(toDomain);
  }

  async upsert(address: PedidosCustomerAddress): Promise<PedidosCustomerAddress> {
    const filter = {
      businessId: address.businessId,
      normalizedPhone: address.normalizedPhone,
      normalizedStreet: address.normalizedStreet,
    };
    const update = {
      $set: {
        phone: address.phone,
        customerName: address.customerName,
        address: address.address,
        updatedAt: address.updatedAt,
      },
      $setOnInsert: {
        id: address.id,
        businessId: address.businessId,
        normalizedPhone: address.normalizedPhone,
        normalizedStreet: address.normalizedStreet,
        createdAt: address.createdAt,
      },
    };
    try {
      const saved = await this.model
        .findOneAndUpdate(filter, update, { upsert: true, returnDocument: 'after' })
        .lean<LeanAddress>();
      return toDomain(saved!);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const saved = await this.model
        .findOneAndUpdate(filter, { $set: update.$set }, { returnDocument: 'after' })
        .lean<LeanAddress>();
      if (!saved) throw error;
      return toDomain(saved);
    }
  }
}
