import 'reflect-metadata';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CATALOG_FILE_MAX_BYTES, inspectCatalogFile } from '../domain/catalog-files';
import { InvalidPedidosDataError } from '../domain/errors';
import { CatalogDraftDto, CatalogUploadDto, PublishCatalogDto } from './dto/storefront.dto';
import { PedidosCatalogController } from './storefront.controller';

it('requires authentication, administration and the business module for catalog management', () => {
  assert.deepEqual(Reflect.getMetadata('__guards__', PedidosCatalogController).map((guard: Function) => guard.name),
    ['AuthenticationGuard', 'BusinessAdminGuard', 'BusinessModuleGuard']);
});

it('validates draft and publication shape, folder uniqueness and allowed image URLs', async () => {
  const product = { id: 'coffee', name: 'Coffee', description: '', price: 1, category: 'Food', available: true,
    createdAt: new Date().toISOString(), image: '/images/test.png', gallery: ['https://example.org/file.webp'] };
  const options = { whitelist: true, forbidNonWhitelisted: true };
  for (const dto of [PublishCatalogDto, CatalogDraftDto]) {
    const data = dto === PublishCatalogDto ? { version: 0, draftVersion: 1 } : { draftVersion: 0, folders: ['General'] };
    const check = (change: object) => validate(plainToInstance<object, object>(dto, { ...data, products: [product], ...change }), options);
    assert.equal((await check({})).length, 0);
    for (const change of [{ files: [] }, { draftVersion: -1 }, { products: [product, product] },
      { products: [{ ...product, image: 'data:image/png;base64,AAAA' }] },
      { products: [{ ...product, gallery: ['javascript:alert(1)'] }] },
      { products: [{ ...product, image: 'https://example.org/' + 'x'.repeat(2048) }] },
      { products: [{ ...product, badField: true }] },
    ]) assert.ok((await check(change)).length);
    if (dto === CatalogDraftDto) assert.ok((await check({ folders: ['General', 'general'] })).length);
  }
  assert.ok((await validate(plainToInstance(CatalogUploadDto, { businessId: 'other' }), options)).length);
});

it('checks file signatures, MIME, empty files and the maximum size', () => {
  const inspect = (buffer: Buffer, mimetype: string) =>
    inspectCatalogFile('biz', 'General', { buffer, mimetype, originalname: 'image.jpg' }, new Date());
  for (const [type, data] of [
    ['image/png', Buffer.from('89504e470d0a1a0a', 'hex')],
    ['image/jpeg', Buffer.from('ffd8ff', 'hex')],
    ['image/webp', Buffer.from('RIFF1234WEBP')],
  ] as const) {
    assert.equal(inspect(data, type).contentType, type);
    assert.throws(() => inspect(data, 'image/gif'), InvalidPedidosDataError);
    assert.throws(() => inspect(Buffer.concat([data, Buffer.alloc(CATALOG_FILE_MAX_BYTES)]), type), InvalidPedidosDataError);
  }
  for (const bytes of [Buffer.alloc(0), Buffer.from('<svg/>'), Buffer.from('GIF89a')]) {
    assert.throws(() => inspect(bytes, 'image/png'), InvalidPedidosDataError);
  }
});
