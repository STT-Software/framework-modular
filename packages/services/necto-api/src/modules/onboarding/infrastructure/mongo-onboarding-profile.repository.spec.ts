import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import mongoose from 'mongoose';
import { PhoneAlreadyInUseError } from '../domain/errors';
import { IntroViewSchema } from './intro-view.schema';
import { MongoOnboardingCustomerDirectory } from './mongo-onboarding-customer-directory';
import { MongoOnboardingProfileRepository } from './mongo-onboarding-profile.repository';
import { OnboardingProfileSchema } from './onboarding-profile.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;
it('completes profiles without phones and preserves owner data on later updates and concurrent saves', { skip: !uri }, async () => {
  const db = await mongoose.createConnection(uri!).asPromise();
  const profiles = db.model('Profile', OnboardingProfileSchema, `test_profiles_${randomUUID()}`);
  const views = db.model('IntroView', IntroViewSchema, `test_views_${randomUUID()}`);
  const repo = new MongoOnboardingProfileRepository(profiles, views);
  const directory = new MongoOnboardingCustomerDirectory(profiles);
  const now = new Date();
  try {
    await Promise.all([profiles.init(), views.init()]);
    const first = await repo.saveSources('one', ['other'], '$phone', now);
    const second = await repo.saveSources('two', [], null, now);
    assert.deepEqual(first, { userId: 'one', sources: ['other'], sourceOther: '$phone', completedAt: now, phone: null });
    assert.equal(second.phone, null);
    assert.deepEqual(await directory.listForUsers(['two']), [{ userId: 'two', sources: [], sourceOther: null, completed: true }]);
    const mobile = '+573001234567';
    assert.deepEqual(await repo.savePhone('one', mobile), { ...first, phone: mobile });
    await assert.rejects(repo.savePhone('two', mobile), PhoneAlreadyInUseError);
    assert.deepEqual(await repo.findByUserId('two'), second);
    const changed = await repo.saveSources('one', ['family'], null, new Date(now.getTime() + 60_000));
    assert.deepEqual(changed, { ...first, phone: mobile, sources: ['family'], sourceOther: null });

    await Promise.all([
      repo.savePhone('three', '+573009998877'),
      repo.saveSources('three', ['tiktok'], null, now),
    ]);
    assert.deepEqual(await repo.findByUserId('three'), {
      userId: 'three', sources: ['tiktok'], sourceOther: null, completedAt: now, phone: '+573009998877',
    });
  } finally {
    await Promise.all([profiles.collection.drop(), views.collection.drop()]);
    await db.close();
  }
});
