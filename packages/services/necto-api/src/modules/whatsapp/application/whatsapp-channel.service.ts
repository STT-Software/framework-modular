import { Injectable, Optional } from '@nestjs/common';
import { BusinessModuleAccess } from '../../businesses/public';
import { WhatsAppChannel, type WhatsAppRequest, type WhatsAppSendResult } from '../domain/channel';
import { invalidRequest, requestKey, WhatsAppOutbox } from '../domain/request';

@Injectable()
export class WhatsAppChannelService extends WhatsAppChannel {
  constructor(
    private readonly access: BusinessModuleAccess,
    @Optional() private readonly outbox?: WhatsAppOutbox,
  ) { super(); }

  async send(input: WhatsAppRequest): Promise<WhatsAppSendResult> {
    const reason = invalidRequest(input);
    if (reason) return { status: 'rejected', reason };
    // Snapshot before the first await so authorization and persistence use the same business and recipient.
    const request = structuredClone(input);
    if (!await this.access.isEnabled(request.businessId, request.module)) {
      return { status: 'rejected', reason: 'module-disabled' };
    }
    if (!this.outbox) return { status: 'rejected', reason: 'channel-unavailable' };
    return this.outbox.enqueue(requestKey(request), request);
  }
}
