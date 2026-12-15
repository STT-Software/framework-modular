import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, type Model } from 'mongoose';
import { ConcurrentPedidosChangeError } from '../domain/errors';
import { PedidosCatalogRepository, type CatalogProduct, type PublishedCatalog } from '../domain/storefront';

@Schema({ collection: 'pedidos_catalogs', versionKey: false })
export class PedidosCatalogRecord {
  @Prop({ type: String, required: true, unique: true })
  businessId: string;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({ type: [MongoSchema.Types.Mixed], required: true })
  products: CatalogProduct[];
}

export const PedidosCatalogSchema = SchemaFactory.createForClass(PedidosCatalogRecord);

@Injectable()
export class MongoPedidosCatalogRepository extends PedidosCatalogRepository implements OnModuleInit {
  constructor(@InjectModel(PedidosCatalogRecord.name) private readonly model: Model<PedidosCatalogRecord>) {
    super();
  }

  async onModuleInit() {
    await this.model.init();
  }

  async get(businessId: string) {
    return this.model.findOne({ businessId }, { _id: 0, products: 1, version: 1 }).lean<PublishedCatalog>();
  }

  async publish(businessId: string, { version, products }: PublishedCatalog) {
    try {
      const saved = await this.model.findOneAndUpdate(
        { businessId, version },
        { $set: { products }, $inc: { version: 1 } },
        { upsert: version === 0, returnDocument: 'after' },
      ).lean();
      if (!saved) throw new ConcurrentPedidosChangeError();
      return { version: saved.version, products: saved.products };
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ConcurrentPedidosChangeError();
      throw error;
    }
  }
}
