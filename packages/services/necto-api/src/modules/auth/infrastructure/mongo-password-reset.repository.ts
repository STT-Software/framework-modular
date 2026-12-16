import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { InvalidPasswordResetError } from '../domain/errors';
import { PasswordResetRepository, type PasswordReset } from '../domain/password-reset.repository';
import { PasswordResetRecord } from './password-reset.schema';

@Injectable()
export class MongoPasswordResetRepository extends PasswordResetRepository {
  constructor(@InjectModel(PasswordResetRecord.name) private readonly model: Model<PasswordResetRecord>) {
    super();
    // Carry the transaction's session into the SuperAdminRepository update, as in Pedidos.
    model.db.base.set('transactionAsyncLocalStorage', true);
  }

  async find(key: string) {
    return this.model.findOne({ key }).lean().exec();
  }

  async issue(reset: PasswordReset, previousId?: string) {
    try {
      const result = await this.model.updateOne(
        { key: reset.key, challengeId: previousId ?? null },
        { $set: reset },
        { upsert: true },
      );
      return result.modifiedCount === 1 || result.upsertedCount === 1;
    } catch (error) {
      // A concurrent request already replaced or created this address's challenge.
      if (error instanceof Error && 'code' in error && error.code === 11000) return false;
      throw error;
    }
  }

  async reserveAttempt(key: string, now: Date, limit: number) {
    return this.model.findOneAndUpdate(
      { key, consumed: false, expiresAt: { $gt: now }, attempts: { $lt: limit } },
      { $inc: { attempts: 1 } },
      { new: true },
    ).lean().exec();
  }

  async consume(reset: PasswordReset, now: () => Date, update: () => Promise<void>) {
    await this.model.db.transaction(async () => {
      const result = await this.model.updateOne(
        { key: reset.key, challengeId: reset.challengeId, consumed: false, expiresAt: { $gt: now() } },
        { $set: { consumed: true } },
      );
      if (!result.modifiedCount) throw new InvalidPasswordResetError();
      await update();
    });
  }
}
