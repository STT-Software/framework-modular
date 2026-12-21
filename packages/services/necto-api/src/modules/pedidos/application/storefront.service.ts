import { Injectable } from '@nestjs/common';
import { Clock } from '../../../platform/time/clock';
import {
  ConcurrentPedidosChangeError, InvalidPedidosDataError, PedidosBusinessNotFoundError,
  PedidosIdempotencyConflictError, PedidosOrderNotFoundError,
} from '../domain/errors';
import type { PedidosOrder } from '../domain/order';
import { fromCents, roundMoney, toCents } from '../domain/money';
import { createOrder } from '../domain/order-operations';
import { PedidosOrderRepository } from '../domain/pedidos-order.repository';
import { PedidosCatalogRepository, type PublishedCatalog, type StorefrontOrder } from '../domain/storefront';
import { fingerprintOf } from './fingerprint';
import { creationPolicy, PedidosOperationService } from './pedidos-operation.service';
import { PedidosWrites } from './pedidos-writes';
import { normalizeStorefrontOrder } from '../domain/storefront-customer';

// Versions guard a new purchase. A saved order already has a price and a receipt.
function orderFingerprint(input: StorefrontOrder) {
  const { customerName, customerPhone, address, modality, promotion, items } = input;
  const lines = items.map(({ productId, variant, quantity }) => JSON.stringify([productId, variant, quantity])).sort();
  return fingerprintOf({ customerName, customerPhone, address, modality, promotion, lines });
}

function receipt({ id, code, total, currency }: PedidosOrder) {
  return { id, code, total: roundMoney(total), currency };
}

@Injectable()
export class StorefrontService {
  constructor(
    private readonly catalogs: PedidosCatalogRepository,
    private readonly operations: PedidosOperationService,
    private readonly orders: PedidosOrderRepository,
    private readonly writes: PedidosWrites,
    private readonly clock: Clock,
  ) {}

  async getCatalog(businessId: string) {
    return (await this.catalogs.get(businessId)) ?? { version: 0, products: [] };
  }

  publish(businessId: string, catalog: PublishedCatalog) {
    return this.writes.run(businessId, async () => {
      await this.operations.publishedPolicy(businessId);
      return this.catalogs.publish(businessId, catalog);
    });
  }

  async storefront(businessId: string) {
    const { name, currency, policy } = await this.operations.publishedPolicy(businessId);
    const catalog = await this.catalogs.get(businessId);
    if (!catalog) throw new PedidosBusinessNotFoundError();
    return {
      name, currency, profile: policy.profile, modalities: policy.modalities,
      policyVersion: policy.version, version: catalog.version,
      shippingPricingMode: policy.shippingPricingMode, flatShippingFee: policy.flatShippingFee,
      freeShippingThreshold: policy.freeShippingThreshold,
      products: catalog.products.filter(product => product.available),
    };
  }

  async checkout(businessId: string, id: string) {
    await this.operations.publishedPolicy(businessId);
    const order = await this.orders.findById(businessId, id);
    if (!order || order.channel !== 'storefront') throw new PedidosOrderNotFoundError();
    return receipt(order);
  }

  async placeOrder(businessId: string, request: StorefrontOrder, key?: string) {
    if (!key || !/^[a-zA-Z0-9_-]{8,64}$/.test(key)) {
      throw new InvalidPedidosDataError({ 'idempotency-key': ['A valid key is required'] });
    }
    const input = normalizeStorefrontOrder(request);
    const idempotencyKey = 'store:' + key;
    const idempotencyFingerprint = orderFingerprint(input);
    return this.writes.run(businessId, async () => {
      const { currency, policy } = await this.operations.publishedPolicy(businessId);
      const existing = await this.orders.findByIdempotencyKey(businessId, idempotencyKey);
      if (existing) {
        // Retain exact replays of orders saved with the previous, versioned fingerprint.
        if (existing.idempotencyFingerprint !== idempotencyFingerprint && existing.idempotencyFingerprint !== fingerprintOf(input)) {
          throw new PedidosIdempotencyConflictError();
        }
        return receipt(existing);
      }
      const catalog = await this.catalogs.get(businessId);
      if (!catalog || input.catalogVersion !== catalog.version || input.policyVersion !== policy.version) {
        throw new ConcurrentPedidosChangeError();
      }
      const products = new Map(catalog.products.map(product => [product.id, product]));
      const items = input.items.map(({ productId, variant, quantity }) => {
        const product = products.get(productId);
        if (!product?.available || (product.variants?.length ? !variant || !product.variants.includes(variant) : variant)) {
          throw new InvalidPedidosDataError({ items: ['Unknown or unavailable product or variant'] });
        }
        return { productId, variant, name: product.name, unitPrice: product.price, quantity };
      });
      const subtotalCents = items.reduce((sum, item) => sum + toCents(item.unitPrice) * item.quantity, 0);
      const discount = input.promotion ? fromCents(Math.round(subtotalCents / 10)) : 0;
      const methods = policy.allowedOrderPaymentMethods;
      const draft = createOrder({
        businessId, currency, configVersion: policy.version, code: 'P-000',
        idempotencyKey, idempotencyFingerprint, policy: creationPolicy(policy),
        actor: {
          name: 'Tienda pública', email: 'storefront@necto.invalid', role: 'operator',
          stages: ['confirmation'], canCollectCash: false,
        },
      }, {
        customerName: input.customerName, customerPhone: input.customerPhone, modality: input.modality,
        address: input.address ? { street: input.address } : undefined,
        items, channel: 'storefront', paid: false,
        paymentMethod: methods.includes('card') ? 'card' : methods[0],
        extraCharges: discount ? [{ label: 'Descuento especial (10%)', amount: -discount }] : [],
      }, this.clock.now());
      const code = await this.orders.nextOrderCode(businessId);
      return receipt(await this.orders.insert({ ...draft, code }));
    });
  }
}
