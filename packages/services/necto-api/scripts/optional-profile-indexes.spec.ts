import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { mongo } from 'mongoose';
import { migrateOptionalProfileIndexes } from './optional-profile-indexes';

const uri = process.env.NECTO_TEST_MONGODB_URI;
it('retains existing documents and unique values while allowing multiple registrations without personal fields', { skip: !uri }, async () => {
  const client = new mongo.MongoClient(uri!);
  const admins = client.db().collection(`test_admin_indexes_${randomUUID()}`);
  const profiles = client.db().collection(`test_profile_indexes_${randomUUID()}`);
  try {
    const identity = { identityDocumentType: 'CC', identityDocument: '1032556778' };
    const mobile = { phone: '+573001234567' };
    const oldIdentity = await admins.createIndex({ identityDocumentType: 1, identityDocument: 1 }, { unique: true });
    const oldPhone = await profiles.createIndex({ phone: 1 }, { unique: true });
    const other = await profiles.createIndex({ userId: 1 }, { unique: true });
    await admins.insertOne({ ...identity });
    await profiles.insertOne({ userId: 'a', ...mobile });

    assert.equal((await migrateOptionalProfileIndexes(admins, profiles, false)).length, 2);
    assert.equal(await admins.indexExists(oldIdentity), true);
    assert.equal(await profiles.indexExists(oldPhone), true);
    assert.equal((await migrateOptionalProfileIndexes(admins, profiles, true)).length, 2);
    assert.deepEqual(await migrateOptionalProfileIndexes(admins, profiles, true), []);
    assert.equal(await admins.indexExists(oldIdentity), false);
    assert.equal(await profiles.indexExists(oldPhone), false);
    assert.equal(await profiles.indexExists(other), true);
    assert.equal(await admins.countDocuments(identity), 1);
    assert.equal(await profiles.countDocuments(mobile), 1);

    await admins.insertMany([{}, {}, { ...identity, identityDocumentType: 'PA' }]);
    await profiles.insertMany([{ userId: 'b' }, { userId: 'c' }]);
    await assert.rejects(admins.insertOne({ ...identity }), { code: 11000 });
    await assert.rejects(profiles.insertOne({ userId: 'd', ...mobile }), { code: 11000 });
  } finally {
    await Promise.all([admins.drop(), profiles.drop()]);
    await client.close();
  }
});

it('refuses an unexpected legacy definition before changing either collection', { skip: !uri }, async () => {
  const client = new mongo.MongoClient(uri!);
  const admins = client.db().collection(`test_admin_indexes_${randomUUID()}`);
  const profiles = client.db().collection(`test_profile_indexes_${randomUUID()}`);
  try {
    const legacy = await admins.createIndex({ identityDocumentType: 1, identityDocument: 1 }, { unique: true });
    await profiles.createIndex({ phone: 1 });
    await assert.rejects(migrateOptionalProfileIndexes(admins, profiles, true), /Unexpected definition of phone_1/);
    assert.equal(await admins.indexExists(legacy), true);
    assert.equal(await profiles.indexExists('phone_1'), true);
  } finally {
    await Promise.all([admins.drop(), profiles.drop()]);
    await client.close();
  }
});
