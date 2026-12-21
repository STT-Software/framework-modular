import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import { fileUrl, inspectCatalogFile, referencesFile, type ImageUpload } from '../domain/catalog-files';
import {
  CatalogFileInUseError, CatalogFileNotFoundError, ConcurrentPedidosChangeError, InvalidPedidosDataError,
} from '../domain/errors';
import {
  CatalogAdminRepository, type CatalogDraft, type CatalogProduct, type CatalogPublication, type CatalogState,
} from '../domain/storefront';
import { PedidosOperationService } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';

function checkReferences(state: CatalogState, products: CatalogProduct[]) {
  const urls = new Set(state.files.map(file => file.url));
  for (const product of products) {
    for (const url of [product.image, ...(product.gallery ?? [])]) {
      if (url?.toLowerCase().startsWith('/pedidos/') && !urls.has(url)) {
        throw new InvalidPedidosDataError({ image: ['Unknown catalog file'] });
      }
    }
  }
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly catalogs: CatalogAdminRepository,
    private readonly operations: PedidosOperationService,
    private readonly writes: PedidosWrites,
    private readonly clock: Clock,
  ) {}

  get(businessId: string) {
    return this.writes.run(businessId, () => this.catalogs.workspace(businessId));
  }

  saveDraft(businessId: string, draft: CatalogDraft) {
    return this.writes.run(businessId, async () => {
      const current = await this.catalogs.workspace(businessId);
      if (draft.draftVersion !== current.draftVersion) throw new ConcurrentPedidosChangeError();
      checkReferences(current, draft.products);
      if (current.files.some(file => !draft.folders.includes(file.folder))) {
        throw new InvalidPedidosDataError({ folders: ['Cannot remove a folder with files'] });
      }
      return this.catalogs.saveDraft(businessId, draft);
    });
  }

  publish(businessId: string, input: CatalogPublication) {
    return this.writes.run(businessId, async () => {
      await this.operations.publishedPolicy(businessId);
      const current = await this.catalogs.workspace(businessId);
      if (current.version !== input.version || (input.draftVersion !== undefined && input.draftVersion !== current.draftVersion)) {
        throw new ConcurrentPedidosChangeError();
      }
      // A legacy client does not know about drafts. Never discard an independently edited one.
      if (input.draftVersion === undefined && JSON.stringify(current.draftProducts) !== JSON.stringify(current.products)
        && JSON.stringify(current.draftProducts) !== JSON.stringify(input.products)) throw new ConcurrentPedidosChangeError();
      checkReferences(current, input.products);
      return this.catalogs.publish(businessId, { ...input, draftVersion: current.draftVersion });
    });
  }

  upload(businessId: string, folder: string | undefined, upload: ImageUpload | undefined) {
    return this.writes.run(businessId, async () => {
      const { folders } = await this.catalogs.workspace(businessId);
      const target = folder?.trim() || folders[0];
      if (!folders.includes(target)) throw new InvalidPedidosDataError({ folder: ['Unknown folder'] });
      if (!upload) throw new InvalidPedidosDataError({ file: ['Image required'] });
      const file = inspectCatalogFile(businessId, target, upload, this.clock.now());
      await this.catalogs.addFile(businessId, file, upload.buffer);
      return file;
    });
  }

  async publicFile(businessId: string, id: string) {
    await this.operations.publishedPolicy(businessId);
    const catalog = await this.catalogs.get(businessId);
    const url = fileUrl(businessId, id);
    if (!catalog?.products.some(product => product.available && referencesFile(product, url))) {
      throw new CatalogFileNotFoundError();
    }
    return this.file(businessId, id);
  }

  async file(businessId: string, id: string) {
    const file = await this.catalogs.file(businessId, id);
    if (!file) throw new CatalogFileNotFoundError();
    return file;
  }

  remove(businessId: string, id: string) {
    return this.writes.run(businessId, async () => {
      const { products, draftProducts } = await this.catalogs.workspace(businessId);
      const url = fileUrl(businessId, id);
      if ([...products, ...draftProducts].some(product => referencesFile(product, url))) throw new CatalogFileInUseError();
      if (!await this.catalogs.deleteFile(businessId, id)) throw new CatalogFileNotFoundError();
    });
  }
}
