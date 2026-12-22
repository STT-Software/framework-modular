import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Schema } from 'mongoose';
import { PedidosBoardLayoutRepository, type OrderBoardColumn, type OrderBoardLayout } from '../domain/board-layout';
import { ConcurrentPedidosChangeError } from '../domain/errors';

export interface StoredBoardLayout extends OrderBoardLayout {
  businessId: string;
  updatedBy: string;
  updatedAt: Date;
}

export const BOARD_LAYOUT_MODEL = 'PedidosBoardLayout';
const columnSchema = new Schema<OrderBoardColumn>({
  id: { type: String, required: true },
  label: { type: String, required: true },
  color: { type: String, required: true },
  isDefault: { type: Boolean, required: true },
}, { _id: false });

export const BoardLayoutSchema = new Schema<StoredBoardLayout>({
  businessId: { type: String, required: true, unique: true },
  version: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  columns: { type: [columnSchema], required: true },
  updatedBy: { type: String, required: true },
  updatedAt: { type: Date, required: true },
}, { collection: 'pedidos_board_layouts', versionKey: false });

function toLayout({ version, columns }: StoredBoardLayout): OrderBoardLayout {
  return { version, columns };
}

@Injectable()
export class MongoPedidosBoardLayoutRepository extends PedidosBoardLayoutRepository implements OnModuleInit {
  constructor(@InjectModel(BOARD_LAYOUT_MODEL) private readonly layouts: Model<StoredBoardLayout>) {
    super();
  }

  async onModuleInit() {
    await this.layouts.init();
  }

  async get(businessId: string) {
    const layout = await this.layouts.findOne({ businessId }).lean();
    return layout ? toLayout(layout) : null;
  }

  async save(businessId: string, expectedVersion: number, columns: OrderBoardColumn[], updatedBy: string, now: Date) {
    try {
      const saved = await this.layouts.findOneAndUpdate(
        { businessId, version: expectedVersion },
        { $set: { version: expectedVersion + 1, columns, updatedBy, updatedAt: now } },
        { upsert: expectedVersion === 0, returnDocument: 'after', runValidators: true },
      ).lean();
      if (!saved) throw new ConcurrentPedidosChangeError();
      return toLayout(saved);
    } catch (error) {
      // Two first writes can both match an empty board. Only one can insert the business key.
      if (error instanceof Error && 'code' in error && error.code === 11000) throw new ConcurrentPedidosChangeError();
      throw error;
    }
  }
}
