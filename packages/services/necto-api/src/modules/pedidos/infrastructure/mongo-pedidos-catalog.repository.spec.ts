import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { createConnection } from 'mongoose';
import { CatalogService } from '../application/catalog.service';
import { PedidosOperationService } from '../application/pedidos-operation.service';
import { PedidosWrites } from '../application/pedidos-writes';
import {
  CatalogFileInUseError, CatalogFileNotFoundError, ConcurrentPedidosChangeError, InvalidPedidosDataError,
} from '../domain/errors';
import { DEFAULT_FOLDERS } from '../domain/storefront';
import {
  MongoPedidosCatalogRepository, PedidosCatalogFileRecord, PedidosCatalogFileSchema, PedidosCatalogRecord, PedidosCatalogSchema,
} from './mongo-pedidos-catalog.repository';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('isolates files, drafts, legacy catalogs and versioned publications in MongoDB', { skip: !uri }, async () => {
  const db = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
  const catalogs = db.model<PedidosCatalogRecord>(PedidosCatalogRecord.name, PedidosCatalogSchema);
  const files = db.model<PedidosCatalogFileRecord>(PedidosCatalogFileRecord.name, PedidosCatalogFileSchema);
  const repo = new MongoPedidosCatalogRepository(catalogs, files);
  const policy = Object.assign(Object.create(PedidosOperationService.prototype), { async publishedPolicy() {} });
  const api = new CatalogService(repo, policy, new PedidosWrites(), { now: () => new Date() });
  const id = randomUUID();
  const other = randomUUID();
  const filter = { businessId: { $in: [id, other] } };
  try {
    await repo.onModuleInit();
    assert.deepEqual(await api.get(id), {
      version: 0, draftVersion: 0, products: [], draftProducts: [], folders: DEFAULT_FOLDERS, files: [],
    });
    const upload = { buffer: Buffer.from('89504e470d0a1a0a', 'hex'), mimetype: 'image/png', originalname: 'photo.png' };
    const file = await api.upload(id, undefined, upload);
    assert.deepEqual((await api.file(id, file.id)).data, upload.buffer);
    assert.equal(await repo.file(other, file.id), null);
    await assert.rejects(api.remove(other, file.id), CatalogFileNotFoundError);
    const product = { id: 'product', name: 'Coffee', description: '', available: true, category: 'Food',
      price: 30, image: file.url, createdAt: new Date().toISOString() };
    const draft = { draftVersion: 0, products: [{ ...product, gallery: undefined, variants: undefined }], folders: [...DEFAULT_FOLDERS, 'Summer'] };
    await assert.rejects(api.saveDraft(other, draft), InvalidPedidosDataError);
    const saved = await api.saveDraft(id, draft);
    assert.equal(saved.draftVersion, 1);
    assert.deepEqual(saved.draftProducts, [product]);
    assert.deepEqual((await catalogs.findOne({ businessId: id }).lean())?.draftProducts, [product]);
    assert.deepEqual(saved.files, [file]);
    assert.deepEqual(saved.products, []);
    assert.equal(await repo.get(id), null);
    await assert.rejects(api.publicFile(id, file.id), CatalogFileNotFoundError);
    await assert.rejects(repo.saveDraft(id, draft), ConcurrentPedidosChangeError);
    await assert.rejects(api.publish(id, { version: 0, draftVersion: 0, products: [] }), ConcurrentPedidosChangeError);
    const published = await api.publish(id, { version: 0, draftVersion: 1, products: saved.draftProducts });
    assert.equal(published.version, 1);
    assert.equal(published.draftVersion, 2);
    assert.deepEqual(published.products, published.draftProducts);
    assert.deepEqual(published.folders, draft.folders);
    assert.deepEqual(published.files, [file]);
    assert.deepEqual((await api.publicFile(id, file.id)).data, upload.buffer);
    await assert.rejects(api.publicFile(other, file.id), CatalogFileNotFoundError);
    await assert.rejects(repo.publish(id, { version: 0, products: [] }), ConcurrentPedidosChangeError);
    await api.saveDraft(id, { ...draft, draftVersion: 2, products: [] });
    assert.equal((await repo.get(id))?.products.length, 1);
    await assert.rejects(api.remove(id, file.id), CatalogFileInUseError);
    await api.publish(id, { version: 1, draftVersion: 3, products: [{ ...product, available: false }] });
    await assert.rejects(api.publicFile(id, file.id), CatalogFileNotFoundError);
    await api.publish(id, { version: 2, draftVersion: 4, products: [] });
    await api.remove(id, file.id);
    await assert.rejects(api.file(id, file.id), CatalogFileNotFoundError);
    const legacy = { ...product, image: 'data:image/png;base64,' + upload.buffer.toString('base64') };
    await catalogs.collection.insertOne({ businessId: other, version: 7, products: [legacy] });
    const before = await api.get(other);
    assert.equal(before.draftVersion, 0);
    assert.deepEqual(before.products, before.draftProducts);
    assert.equal(before.files.length, 1);
    assert.ok(!JSON.stringify(before).includes('data:'));
    assert.equal((await api.saveDraft(other, draftWithoutPhoto())).version, 7);
    assert.deepEqual((await repo.get(other))?.products, [legacy]);
  } finally {
    await Promise.all([catalogs.deleteMany(filter), files.deleteMany(filter)]);
    await db.close();
  }
});

function draftWithoutPhoto() {
  return { products: [], folders: DEFAULT_FOLDERS, draftVersion: 0 };
}
