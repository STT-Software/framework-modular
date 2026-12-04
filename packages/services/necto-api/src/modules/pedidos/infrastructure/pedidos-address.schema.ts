import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { OrderAddressRecord, OrderAddressSchema } from './pedidos-order.schema';

/** MongoDB document for a reusable customer delivery address (`pedidos_customer_addresses`). */
@Schema({ collection: 'pedidos_customer_addresses', versionKey: false })
export class PedidosAddressRecord {
  @Prop({ type: String, required: true })
  id: string;

  @Prop({ type: String, required: true })
  businessId: string;

  @Prop({ type: String, required: true })
  phone: string;

  @Prop({ type: String, required: true })
  normalizedPhone: string;

  @Prop({ type: String, required: true })
  customerName: string;

  @Prop({ type: OrderAddressSchema, required: true })
  address: OrderAddressRecord;

  @Prop({ type: String, required: true })
  normalizedStreet: string;

  @Prop({ type: Date, required: true })
  createdAt: Date;

  @Prop({ type: Date, required: true })
  updatedAt: Date;
}

export const PedidosAddressSchema = SchemaFactory.createForClass(PedidosAddressRecord);

PedidosAddressSchema.index({ businessId: 1, id: 1 }, { unique: true });
PedidosAddressSchema.index({ businessId: 1, normalizedPhone: 1, normalizedStreet: 1 }, { unique: true });
PedidosAddressSchema.index({ businessId: 1, normalizedPhone: 1, updatedAt: -1 });
