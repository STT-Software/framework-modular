export interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  available: boolean;
  variants?: string[];
  image?: string;
  gallery?: string[];
  createdAt: string;
}

export interface PublishedCatalog {
  version: number;
  products: CatalogProduct[];
}

export const DEFAULT_FOLDERS = ['General', 'Productos', 'Promociones'];

export interface CatalogDraft {
  draftVersion: number;
  products: CatalogProduct[];
  folders: string[];
}

export interface CatalogFile {
  id: string;
  name: string;
  folder: string;
  contentType: string;
  sizeBytes: number;
  url: string;
  addedAt: Date;
}

export interface CatalogState extends PublishedCatalog {
  draftVersion: number;
  draftProducts: CatalogProduct[];
  folders: string[];
  files: CatalogFile[];
}

export type CatalogPublication = PublishedCatalog & { draftVersion?: number };

export interface StorefrontOrder {
  catalogVersion: number;
  policyVersion: number;
  customerName: string;
  customerPhone: string;
  modality: 'delivery' | 'pickup';
  address?: string;
  promotion: boolean;
  items: { productId: string; quantity: number; variant?: string }[];
}

export abstract class PedidosCatalogRepository {
  abstract get(businessId: string): Promise<PublishedCatalog | null>;
}

export abstract class CatalogAdminRepository extends PedidosCatalogRepository {
  abstract workspace(businessId: string): Promise<CatalogState>;
  abstract saveDraft(businessId: string, draft: CatalogDraft): Promise<CatalogState>;
  abstract publish(businessId: string, catalog: CatalogPublication): Promise<CatalogState>;
  abstract addFile(businessId: string, file: CatalogFile, data: Buffer): Promise<void>;
  abstract file(businessId: string, id: string): Promise<{ contentType: string; data: Buffer } | null>;
  abstract deleteFile(businessId: string, id: string): Promise<boolean>;
}
