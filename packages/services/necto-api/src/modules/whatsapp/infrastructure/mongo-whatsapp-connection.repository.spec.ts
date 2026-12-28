import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { createConnection, type Connection, type Model } from 'mongoose';
import {
  MongoWhatsAppConnectionRepository, WhatsAppConnectionRecord, WhatsAppConnectionSchema,
} from './mongo-whatsapp-connection.repository';
import { WhatsAppTokenCipher } from './whatsapp-token.cipher';

const uri = process.env.NECTO_TEST_MONGODB_URI;

describe('MongoWhatsAppConnectionRepository (real MongoDB)', { skip: !uri && 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  let connection: Connection;
  let model: Model<WhatsAppConnectionRecord>;
  let repository: MongoWhatsAppConnectionRepository;
  const ids = Array.from({ length: 5 }, () => randomUUID());
  const senderId = () => randomBytes(8).readBigUInt64BE().toString();
  const credentials = (businessId: string) => ({
    businessId, wabaId: senderId(), phoneNumberId: senderId(), accessToken: randomBytes(32).toString('hex'),
  });

  before(async () => {
    connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
    model = connection.model<WhatsAppConnectionRecord>(WhatsAppConnectionRecord.name, WhatsAppConnectionSchema);
    const config = new ConfigService({ NECTO_WHATSAPP_ENCRYPTION_KEY: randomBytes(32).toString('hex') });
    repository = new MongoWhatsAppConnectionRepository(model, new WhatsAppTokenCipher(config));
    await repository.onModuleInit();
  });

  after(async () => {
    try {
      if (connection?.readyState === 1) await model.deleteMany({ _id: { $in: ids } });
    } finally {
      await connection?.close();
    }
  });

  it('keeps one connection per business, stores only ciphertext and omits it from default reads', async () => {
    const first = credentials(ids[0]);
    const { businessId, wabaId, phoneNumberId } = first;
    assert.equal(await repository.find(businessId), null);
    await repository.save(first);
    assert.deepEqual(await repository.find(businessId), { businessId, wabaId, phoneNumberId });
    assert.equal(await repository.findCredentials(ids[1]), null);
    const raw = await connection.db!.collection<WhatsAppConnectionRecord>(model.collection.name).findOne({ _id: businessId });
    assert.ok(raw?.encryptedAccessToken);
    assert.ok(!JSON.stringify(raw).includes(first.accessToken));
    assert.equal((await model.findById(businessId).orFail().lean()).encryptedAccessToken, undefined);
    assert.deepEqual(await repository.findCredentials(businessId), first);
    const replacement = credentials(businessId);
    await assert.rejects(repository.save(replacement, true), /already assigned/);
    await repository.save({ ...first, accessToken: replacement.accessToken }, true);
    assert.equal((await repository.findCredentials(businessId))?.accessToken, replacement.accessToken);
    await repository.save(replacement);
    assert.equal(await model.countDocuments({ _id: businessId }), 1);
    assert.deepEqual(await repository.findCredentials(businessId), replacement);
  });

  it('prevents a racing assignment of the same line to two different businesses', async () => {
    const first = credentials(ids[1]);
    const other = { ...credentials(ids[2]), phoneNumberId: first.phoneNumberId };
    const results = await Promise.allSettled([repository.save(first), repository.save(other)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected')?.reason.message, 'WhatsApp connection already assigned');
    const [winner, loser] = results[0].status === 'fulfilled' ? [first, other] : [other, first];
    assert.deepEqual(await repository.findCredentials(winner.businessId), winner);
    assert.equal(await repository.findCredentials(loser.businessId), null);
  });

  it('rejects copied ciphertext and fails closed without the key', async () => {
    const first = credentials(ids[3]);
    const second = credentials(ids[4]);
    await Promise.all([repository.save(first), repository.save(second)]);
    const disabled = new MongoWhatsAppConnectionRepository(
      model, new WhatsAppTokenCipher(new ConfigService({ NECTO_WHATSAPP_ENCRYPTION_KEY: '' })),
    );
    await assert.rejects(disabled.save(second), /not configured/);
    await assert.rejects(disabled.findCredentials(first.businessId), /not configured/);
    const raw = await model.findById(first.businessId).select('+encryptedAccessToken').orFail().lean();
    await model.updateOne({ _id: second.businessId }, { $set: { encryptedAccessToken: raw.encryptedAccessToken } });
    await assert.rejects(repository.findCredentials(second.businessId), /Unable to decrypt/);
    assert.deepEqual(await repository.findCredentials(first.businessId), first);
  });
});
