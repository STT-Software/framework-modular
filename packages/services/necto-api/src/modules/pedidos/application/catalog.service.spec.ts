import assert from 'node:assert/strict';
import { it } from 'node:test';
import { fileUrl } from '../domain/catalog-files';
import { CatalogFileNotFoundError, ConcurrentPedidosChangeError, InvalidPedidosDataError } from '../domain/errors';
import { CatalogAdminRepository, DEFAULT_FOLDERS } from '../domain/storefront';
import { CatalogService } from './catalog.service';
import { PedidosOperationService } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';

const product = {
  id: 'item', name: 'Coffee', category: 'Food', description: '', price: 10,
  available: true, createdAt: new Date().toISOString(), gallery: [fileUrl('shop', 'photo')],
};

function fixture() {
  const state = {
    version: 3, products: [{ ...product, available: false }], draftVersion: 5, draftProducts: [product],
    folders: DEFAULT_FOLDERS, files: [],
  };
  const repository = Object.assign(Object.create(CatalogAdminRepository.prototype), {
    async workspace() { return state; },
    async get() { return { version: state.version, products: state.products }; },
    async file(businessId: string, id: string) {
      assert.equal(businessId, 'shop');
      assert.equal(id, 'photo');
      return { contentType: 'image/png', data: Buffer.from('photo') };
    },
  });
  const operations = Object.assign(Object.create(PedidosOperationService.prototype), { async publishedPolicy() {} });
  const service = new CatalogService(repository, operations, new PedidosWrites(), { now: () => new Date() });
  return { service, state };
}

it('serves gallery files only for an available publication of the same business', async () => {
  const { service, state } = fixture();
  await assert.rejects(service.publicFile('shop', 'photo'), CatalogFileNotFoundError);
  state.products = [product];
  await assert.rejects(service.publicFile('other', 'photo'), CatalogFileNotFoundError);
  assert.equal((await service.publicFile('shop', 'photo')).data.toString(), 'photo');
  await assert.rejects(service.saveDraft('other', {
    draftVersion: 5, products: [product], folders: DEFAULT_FOLDERS,
  }), InvalidPedidosDataError);
});

it('rejects stale drafts and publications, including legacy clients that would overwrite an independent draft', async () => {
  const { service } = fixture();
  await assert.rejects(service.saveDraft('shop', {
    draftVersion: 4, products: [], folders: DEFAULT_FOLDERS,
  }), ConcurrentPedidosChangeError);
  for (const versions of [{ version: 2, draftVersion: 5 }, { version: 3, draftVersion: 4 }, { version: 3 }]) {
    await assert.rejects(service.publish('shop', { ...versions, products: [] }), ConcurrentPedidosChangeError);
  }
});
