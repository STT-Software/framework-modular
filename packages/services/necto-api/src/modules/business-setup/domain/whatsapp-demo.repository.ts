import type { WhatsAppDemo } from './whatsapp-demo';

export abstract class WhatsAppDemoRepository {
  abstract find(businessId: string): Promise<WhatsAppDemo | null>;
  /** Version zero means first write. A concurrent change raises WhatsAppDemoConflict. */
  abstract save(businessId: string, expectedVersion: number, next: WhatsAppDemo): Promise<void>;
}
