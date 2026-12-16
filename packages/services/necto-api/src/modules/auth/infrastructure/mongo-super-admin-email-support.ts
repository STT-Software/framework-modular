import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { normalizeEmail } from '../../../platform/text/normalize';
import { Clock } from '../../../platform/time/clock';
import { AccountEmailError, SuperAdminEmailSupport } from '../domain/super-admin-email-support';
import { SuperAdminNotFoundError } from '../domain/errors';
import { PendingRegistrationRecord } from './pending-registration.schema';
import { SuperAdminRecord } from './super-admin.schema';

const taken = () => new AccountEmailError('conflict', 'account-email-taken', 'Email already registered or pending registration');
const changed = () => new AccountEmailError('conflict', 'account-email-changed', 'The account email changed');

@Injectable()
export class MongoSuperAdminEmailSupport extends SuperAdminEmailSupport {
  constructor(
    @InjectModel(SuperAdminRecord.name) private readonly accounts: Model<SuperAdminRecord>,
    @InjectModel(PendingRegistrationRecord.name) private readonly registrations: Model<PendingRegistrationRecord>,
    private readonly clock: Clock,
  ) { super(); }

  async checkDestination(id: string, newEmail: string, expectedCurrentEmail?: string) {
    if (!isObjectIdOrHexString(id)) throw new SuperAdminNotFoundError();
    const account = await this.accounts.findById(id).select('email').lean().exec();
    if (!account) throw new SuperAdminNotFoundError();
    const email = normalizeEmail(newEmail);
    if (expectedCurrentEmail !== undefined && account.email !== normalizeEmail(expectedCurrentEmail)) throw changed();
    if (account.email === email) throw new AccountEmailError('invalid', 'account-email-same', 'Choose another email');
    if (await this.accounts.exists({ email }) || await this.registrations.exists({ email, expiresAt: { $gt: this.clock.now() } })) {
      throw taken();
    }
    return account.email;
  }

  async update(id: string, expectedCurrentEmail: string, newEmail: string) {
    const current = await this.checkDestination(id, newEmail, expectedCurrentEmail);
    try {
      const result = await this.accounts.updateOne({ _id: id, email: current }, { $set: { email: normalizeEmail(newEmail) } });
      if (!result.matchedCount) throw changed();
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 11000) throw taken();
      throw error;
    }
  }
}
