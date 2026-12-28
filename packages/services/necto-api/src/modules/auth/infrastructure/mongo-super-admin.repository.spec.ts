import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import mongoose from 'mongoose';
import { DuplicateSuperAdminError } from '../domain/errors';
import { MongoSuperAdminRepository } from './mongo-super-admin.repository';
import { SuperAdminSchema } from './super-admin.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;
it('checks only supplied documents without weakening email, username or document uniqueness', { skip: !uri }, async () => {
  const db = await mongoose.createConnection(uri!).asPromise();
  const accounts = db.model('Owner', SuperAdminSchema, `test_owners_${randomUUID()}`);
  const repo = new MongoSuperAdminRepository(accounts);
  const account = (username: string) => ({
    username, email: `${username}@example.test`, passwordHash: 'test', termsAcceptedAt: new Date(),
  });
  try {
    await accounts.init();
    await repo.create(account('first'));
    assert.equal(await repo.findTakenField(account('second')), null);
    await repo.create(account('second'));
    assert.equal(await repo.findTakenField({ ...account('second'), username: 'third' }), 'email');
    assert.equal(await repo.findTakenField({ ...account('third'), username: 'first' }), 'username');
    const identity = { identityDocumentType: 'CC' as const, identityDocument: '1032556778' };
    await repo.create({ ...account('third'), ...identity });
    const duplicate = { ...account('fourth'), ...identity };
    assert.equal(await repo.findTakenField(duplicate), 'identity document');
    await assert.rejects(repo.create(duplicate), DuplicateSuperAdminError);
    await repo.create({ ...duplicate, identityDocumentType: 'PA' });
  } finally {
    await accounts.collection.drop();
    await db.close();
  }
});
