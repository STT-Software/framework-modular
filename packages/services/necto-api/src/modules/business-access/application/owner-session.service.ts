import { Injectable } from '@nestjs/common';
import { normalizeEmail } from '../../../platform/text/normalize';
import { SuperAdminDirectory } from '../../auth/public';
import { BusinessDirectory } from '../../businesses/public';
import { BusinessNotAdministeredError, OwnerEntryDeniedError, SessionExpiredError } from '../domain/errors';
import { administratorGrant } from './access-grants.service';
import { AdminSessionService } from './admin-session.service';

@Injectable()
export class OwnerSessionService {
  constructor(
    private readonly accounts: SuperAdminDirectory,
    private readonly businesses: BusinessDirectory,
    private readonly sessions: AdminSessionService,
  ) {}

  async enter(ownerId: string, businessId: string, previousCookie?: string) {
    const account = await this.accounts.findById(ownerId);
    if (!account) throw new SessionExpiredError();
    const business = await this.businesses.findOwned(ownerId, businessId);
    if (!business) throw new BusinessNotAdministeredError();
    if (business.status !== 'active') throw new OwnerEntryDeniedError('business-paused');
    const email = normalizeEmail(account.email);
    if (normalizeEmail(business.boss.email) !== email) {
      throw new OwnerEntryDeniedError('not-assigned-boss');
    }

    const started = await this.sessions.start({ email, remember: false, ownerBusinessId: business.id });
    try {
      const grant = await this.sessions.grant(started.session, [administratorGrant(business)]);
      await this.sessions.endByCookie(previousCookie, 'replaced');
      return { started, grant };
    } catch (error) {
      await this.sessions.endById(started.session.id, 'replaced');
      throw error;
    }
  }
}
