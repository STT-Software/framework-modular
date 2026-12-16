import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import mongoose from 'mongoose';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import { MongoSuperAdminEmailSupport } from './mongo-super-admin-email-support';
import { PendingRegistrationSchema } from './pending-registration.schema';
import { SuperAdminSchema } from './super-admin.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('checks existing accounts and active registrations, normalizes and compares the current email at write time', {
  skip: uri ? false : 'set NECTO_TEST_MONGODB_URI to run it',
}, async () => {
  const db = await mongoose.createConnection(uri!).asPromise();
  const accounts = db.model('EmailAccount', SuperAdminSchema);
  const registrations = db.model('EmailRegistration', PendingRegistrationSchema);
  const clock = new FixedClock(new Date().toISOString());
  const support = new MongoSuperAdminEmailSupport(accounts, registrations, clock);
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const [owner, taken, pending] = ids.map(username => ({
    username, email: username + '@necto.test', passwordHash: 'test', identityDocumentType: 'CC' as const,
    identityDocument: username, termsAcceptedAt: clock.now(),
  }));
  try {
    const [account] = await accounts.create([owner, taken]);
    const id = account._id.toString();
    const expiresAt = new Date(clock.now().getTime() + 60_000);
    await registrations.create({
      ...pending, codeHmac: 'test', resendAvailableAt: expiresAt, expiresAt, purgeAt: expiresAt, windowStartedAt: clock.now(),
    });
    await assert.rejects(support.checkDestination(new mongoose.Types.ObjectId().toString(), pending.email), { kind: 'not-found' });
    await assert.rejects(support.checkDestination(id, owner.email.toUpperCase()), { kind: 'invalid', code: 'account-email-same' });
    for (const email of [taken.email, pending.email]) {
      await assert.rejects(support.checkDestination(id, email), { kind: 'conflict', code: 'account-email-taken' });
      await assert.rejects(support.update(id, owner.email, email), { code: 'account-email-taken' });
    }
    clock.advance(60_000);
    await support.update(id, owner.email, '  ' + pending.email.toUpperCase() + ' ');
    assert.equal((await accounts.findById(id))?.email, pending.email);
    await assert.rejects(support.update(id, owner.email, owner.email), { kind: 'conflict', code: 'account-email-changed' });
  } finally {
    await registrations.deleteMany({ username: pending.username });
    await accounts.deleteMany({ username: { $in: ids } });
    await db.close();
  }
});
