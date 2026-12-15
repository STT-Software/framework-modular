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
  abstract publish(businessId: string, catalog: PublishedCatalog): Promise<PublishedCatalog>;
}
