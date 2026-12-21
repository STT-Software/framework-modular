import { createHash } from 'node:crypto';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, type Model } from 'mongoose';
import { ConcurrentPedidosChangeError, InvalidPedidosDataError } from '../domain/errors';
import { fileUrl, inspectCatalogFile } from '../domain/catalog-files';
import {
  CatalogAdminRepository, DEFAULT_FOLDERS, type CatalogDraft, type CatalogFile, type CatalogProduct,
  type CatalogPublication, type CatalogState, type PublishedCatalog,
} from '../domain/storefront';

@Schema({ collection: 'pedidos_catalogs', versionKey: false })
export class PedidosCatalogRecord {
  @Prop({ type: String, required: true, unique: true })
  businessId: string;

  @Prop({ type: Number, required: true })
  version: number;

  @Prop({ type: [MongoSchema.Types.Mixed], required: true })
  products: CatalogProduct[];

  @Prop({ type: Number })
  draftVersion?: number;

  @Prop({ type: [MongoSchema.Types.Mixed], default: undefined })
  draftProducts?: CatalogProduct[];

  @Prop({ type: [String], default: undefined })
  folders?: string[];
}

@Schema({ collection: 'pedidos_catalog_files', versionKey: false })
export class PedidosCatalogFileRecord {
  @Prop({ type: String, required: true }) businessId: string;
  @Prop({ type: String, required: true }) id: string;
  @Prop({ type: String, required: true }) name: string;
  @Prop({ type: String, required: true }) folder: string;
  @Prop({ type: String, required: true }) contentType: string;
  @Prop({ type: Number, required: true }) sizeBytes: number;
  @Prop({ type: Date, required: true }) addedAt: Date;
  @Prop({ type: Buffer, required: true, select: false }) data: Buffer;
}

export const PedidosCatalogFileSchema = SchemaFactory.createForClass(PedidosCatalogFileRecord);
PedidosCatalogFileSchema.index({ businessId: 1, id: 1 }, { unique: true });

export const PedidosCatalogSchema = SchemaFactory.createForClass(PedidosCatalogRecord);

function draftFilter(draftVersion: number) {
  return draftVersion === 0
    ? { $or: [{ draftVersion: 0 }, { draftVersion: { $exists: false } }] }
    : { draftVersion };
}

@Injectable()
export class MongoPedidosCatalogRepository extends CatalogAdminRepository implements OnModuleInit {
  constructor(
    @InjectModel(PedidosCatalogRecord.name) private readonly model: Model<PedidosCatalogRecord>,
    @InjectModel(PedidosCatalogFileRecord.name) private readonly files: Model<PedidosCatalogFileRecord>,
  ) {
    super();
  }

  async onModuleInit() {
    await Promise.all([this.model.init(), this.files.init()]);
  }

  async get(businessId: string) {
    return this.model.findOne({ businessId, version: { $gt: 0 } }, { _id: 0, products: 1, version: 1 }).lean<PublishedCatalog>();
  }

  async workspace(businessId: string): Promise<CatalogState> {
    const record = await this.model.findOne({ businessId }).lean();
    const products = record?.products ?? [];
    const draftProducts = record?.draftProducts ?? products;
    const folders = record?.folders ?? [...DEFAULT_FOLDERS];
    // Earlier publications could embed images. Keep the published document untouched until the next publication.
    for (const product of new Set([...products, ...draftProducts])) {
      // Older Mixed records may contain BSON null for omitted optional DTO fields.
      if (product.image == null) delete product.image;
      if (product.gallery == null) delete product.gallery;
      if (product.variants == null) delete product.variants;
      if (product.image?.startsWith('data:')) product.image = await this.legacyImage(businessId, folders[0], product.image);
      if (product.gallery?.some(url => url.startsWith('data:'))) {
        const gallery: string[] = [];
        for (const url of product.gallery) {
          const image = url.startsWith('data:') ? await this.legacyImage(businessId, folders[0], url) : url;
          if (image) gallery.push(image);
        }
        product.gallery = gallery;
      }
    }
    const files = await this.files.find({ businessId }, { _id: 0, businessId: 0, data: 0 }).sort({ addedAt: -1 }).lean();
    return {
      version: record?.version ?? 0, products,
      draftVersion: record?.draftVersion ?? 0,
      draftProducts, folders,
      files: files.map(file => ({ ...file, url: fileUrl(businessId, file.id) })),
    };
  }

  private async legacyImage(businessId: string, folder: string, url: string) {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,/i.exec(url);
    if (!match) return undefined;
    const buffer = Buffer.from(url.slice(match[0].length), 'base64');
    const id = createHash('sha256').update(buffer).digest('hex').slice(0, 36);
    const mimetype = match[1].toLowerCase();
    try {
      const originalname = 'image-' + id.slice(0, 8) + '.' + mimetype.split('/')[1];
      const meta = inspectCatalogFile(businessId, folder, { buffer, mimetype, originalname }, new Date());
      await this.files.updateOne({ businessId, id }, { $setOnInsert: { ...meta, id, data: buffer } }, { upsert: true });
      return fileUrl(businessId, id);
    } catch (error) {
      if (error instanceof InvalidPedidosDataError) return undefined;
      throw error;
    }
  }

  saveDraft(businessId: string, { draftVersion, products, folders }: CatalogDraft) {
    return this.save(businessId, draftVersion, products, folders);
  }

  publish(businessId: string, { version, draftVersion, products }: CatalogPublication) {
    return this.save(businessId, draftVersion, products, undefined, version);
  }

  private async save(
    businessId: string, draftVersion: number | undefined, products: CatalogProduct[], folders?: string[], version?: number,
  ) {
    const publish = version !== undefined;
    try {
      const result = await this.model.updateOne(
        {
          businessId,
          ...(publish ? { version } : {}),
          ...(draftVersion !== undefined ? draftFilter(draftVersion) : {}),
        },
        {
          $set: { draftProducts: products, ...(publish ? { products } : { folders }) },
          $inc: { draftVersion: 1, ...(publish ? { version: 1 } : {}) },
          $setOnInsert: publish ? { folders: DEFAULT_FOLDERS } : { version: 0, products: [] },
        },
        { ignoreUndefined: true, upsert: (draftVersion ?? 0) === 0 && (version ?? 0) === 0 },
      );
      if (!result.matchedCount && !result.upsertedCount) throw new ConcurrentPedidosChangeError();
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ConcurrentPedidosChangeError();
      throw error;
    }
    return this.workspace(businessId);
  }

  async addFile(businessId: string, file: CatalogFile, data: Buffer) {
    await this.files.create({ ...file, businessId, data });
  }

  async file(businessId: string, id: string) {
    const record = await this.files.findOne({ businessId, id }).select('contentType +data');
    return record ? { contentType: record.contentType, data: Buffer.from(record.data) } : null;
  }

  async deleteFile(businessId: string, id: string) {
    const result = await this.files.deleteOne({ businessId, id });
    return result.deletedCount === 1;
  }
}
