import type { WhatsAppOrderNotice, WhatsAppTurnNotice } from './channel';

export type WhatsAppNotice = WhatsAppTurnNotice | WhatsAppOrderNotice;
export type WhatsAppNoticeSource<M extends WhatsAppNotice['module']> =
  (notice: Extract<WhatsAppNotice, { module: M }>) => Promise<{ trackingUrl?: string } | null>;

/** Each module checks its own operation again before every attempt. Only the channel can select a template. */
export class WhatsAppNoticeSources {
  private readonly sources = new Map<WhatsAppNotice['module'], (notice: WhatsAppNotice) => Promise<{ trackingUrl?: string } | null>>();

  register<M extends WhatsAppNotice['module']>(module: M, source: WhatsAppNoticeSource<M>) {
    if (this.sources.has(module)) throw new Error('WhatsApp notice source already registered');
    this.sources.set(module, notice => source(notice as Extract<WhatsAppNotice, { module: M }>));
    return () => this.sources.delete(module);
  }

  has(module: WhatsAppNotice['module']) { return this.sources.has(module); }

  async prepare(notice: WhatsAppNotice) {
    const source = this.sources.get(notice.module);
    return source ? source(structuredClone(notice)) : null;
  }
}
