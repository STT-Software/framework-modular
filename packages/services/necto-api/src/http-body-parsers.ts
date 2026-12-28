import type { INestApplication } from '@nestjs/common';
import { json, raw, Router } from 'express';

/** Mount before Nest's default parsers, which still handle all other requests. */
export function registerHttpBodyParsers(app: INestApplication): void {
  // Never inflate or decode a webhook before authenticating its exact bytes.
  app.use('/webhooks/whatsapp', Router().post('/', raw({ type: () => true, inflate: false, limit: '3mb' })));
  // Limit the larger payload allowance to catalog publications with embedded photos.
  app.use('/pedidos/businesses/:businessId/catalog', Router().use(json({ limit: '6mb' })));
}
