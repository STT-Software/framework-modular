import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import mongoose from 'mongoose';
import { InvalidPasswordResetError } from '../domain/errors';
import type { PasswordReset } from '../domain/password-reset.repository';
import { MongoPasswordResetRepository } from './mongo-password-reset.repository';
import { MongoSuperAdminRepository } from './mongo-super-admin.repository';
import { PasswordResetRecord, PasswordResetSchema } from './password-reset.schema';
import { SuperAdminRecord, SuperAdminSchema } from './super-admin.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('MongoDB atomically rotates, limits attempts, rolls back and consumes one reset', { skip: !uri }, async () => {
  const db = await mongoose.createConnection(uri!, { serverSelectionTimeoutMS: 5000 }).asPromise();
  const codes = db.model(PasswordResetRecord.name, PasswordResetSchema);
  const admins = db.model(SuperAdminRecord.name, SuperAdminSchema);
  const resets = new MongoPasswordResetRepository(codes);
  const accounts = new MongoSuperAdminRepository(admins);
  const key = randomUUID();
  const email = `${key}@example.test`;
  try {
    await Promise.all([codes.init(), admins.init()]);
    const account = await accounts.create({
      username: key.slice(0, 24), email, passwordHash: 'before', termsAcceptedAt: new Date(),
      identityDocumentType: 'PA', identityDocument: key.slice(0, 16),
    });
    const challenge: PasswordReset = {
      key, accountId: account.id, challengeId: randomUUID(), codeHmac: 'a'.repeat(64), attempts: 0,
      consumed: false, sentAt: [new Date()], expiresAt: new Date(Date.now() + 600_000), purgeAt: new Date(Date.now() + 3_600_000),
    };
    const issued = await Promise.all([resets.issue(challenge), resets.issue({ ...challenge, challengeId: randomUUID() })]);
    assert.equal(issued.filter(Boolean).length, 1);
    const original = (await resets.find(key))!;
    const attempts = await Promise.all(Array.from({ length: 9 }, () => resets.reserveAttempt(key, new Date(), 5)));
    assert.equal(attempts.filter(Boolean).length, 5);
    const current = { ...challenge, challengeId: randomUUID() };
    assert.equal(await resets.issue(current, original.challengeId), true);
    const now = () => new Date();
    const update = async () => { assert.equal(await accounts.updatePasswordHash(account.id, email, 'after'), true); };
    await assert.rejects(resets.consume(original, now, update), InvalidPasswordResetError);
    await assert.rejects(resets.consume(current, now, async () => {
      await update();
      throw new Error('rollback');
    }), /rollback/);
    assert.equal((await accounts.findById(account.id))?.passwordHash, 'before');
    assert.equal((await resets.find(key))?.consumed, false);
    const results = await Promise.allSettled([resets.consume(current, now, update), resets.consume(current, now, update)]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal((await accounts.findById(account.id))?.passwordHash, 'after');
    assert.equal(await resets.reserveAttempt(key, now(), 5), null);
  } finally {
    await codes.deleteOne({ key });
    await admins.deleteOne({ email });
    await db.close();
  }
});
