import { randomUUID } from 'node:crypto';
import { InvalidPedidosDataError } from './errors';
import type { CatalogFile, CatalogProduct } from './storefront';

export const CATALOG_FILE_MAX_BYTES = 2 * 1024 * 1024;
export const CATALOG_IMAGE_URL = /^(?:https:\/\/[^\s/\\]+(?:\/[^\s\\]*)?|\/images\/(?!.*\.\.)[\w./-]+|\/pedidos\/storefront\/[\w-]+\/files\/[\da-f-]{36})$/i;

export function fileUrl(businessId: string, id: string) {
  return '/pedidos/storefront/' + businessId + '/files/' + id;
}

export function referencesFile(product: CatalogProduct, url: string) {
  return product.image === url || product.gallery?.includes(url);
}

export interface ImageUpload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

export function inspectCatalogFile(businessId: string, folder: string, upload: ImageUpload | undefined, now: Date): CatalogFile {
  const data = upload?.buffer;
  if (!data?.length || data.length > CATALOG_FILE_MAX_BYTES) {
    throw new InvalidPedidosDataError({ file: ['Expected an image of up to 2 MB'] });
  }
  const contentType = data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
    ? 'image/png'
    : data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
      ? 'image/jpeg'
      : data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP'
        ? 'image/webp' : null;
  if (!contentType || upload?.mimetype !== contentType) {
    throw new InvalidPedidosDataError({ file: ['Expected matching PNG, JPEG or WebP content and MIME type'] });
  }
  const id = randomUUID();
  return {
    id, name: upload.originalname.trim().slice(0, 255), folder, contentType, sizeBytes: data.length,
    url: fileUrl(businessId, id), addedAt: now,
  };
}
