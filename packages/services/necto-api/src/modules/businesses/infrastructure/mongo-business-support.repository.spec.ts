import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import mongoose, { type Model } from 'mongoose';
import { EventBus } from '../../../platform/events/event-bus';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import { BusinessSupportOperationsService } from '../application/business-support-operations.service';
import { BusinessService } from '../application/business.service';
import type { BusinessSupportOperation } from '../domain/business-support-operations';
import type { BossInput, BusinessDraft } from '../domain/business';
import {
  BusinessCreationTransferredError, SupportBusinessChangedError, SupportBusinessNotFoundError, SupportBusinessOperationReusedError,
} from '../domain/errors';
import { BossAssigned } from '../domain/events';
import { BusinessRecord, BusinessSchema } from './business.schema';
import { MongoBusinessRepository } from './mongo-business.repository';

const URI = process.env.NECTO_TEST_MONGODB_URI;
const DELEGATE = { name: 'Original delegate', email: 'delegate@necto.test' };

function draft(boss: BossInput = DELEGATE): BusinessDraft {
  return {
    profile: {
      name: 'Support Fixture', category: 'gastronomy', categoryOther: null, legalName: null, taxId: null, phone: null,
      address: 'Fixture address', supportEmail: 'contact@necto.test', website: null, currency: 'COP', timezone: 'America/Bogota',
      modules: ['pedidos', 'agendamiento'],
    },
    boss,
  };
}

describe('Business support operations (real MongoDB)', { skip: URI ? false : 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  let model: Model<BusinessRecord>;
  let repository: MongoBusinessRepository;
  let ownerOperations: BusinessService;
  let supportOperations: BusinessSupportOperationsService;
  const announced: BossAssigned[] = [];
  const ownerIds: string[] = [];

  function createOwner(name: string) {
    const id = randomUUID();
    ownerIds.push(id);
    return { id, name, email: `${id}@necto.test` };
  }

  before(async () => {
    await mongoose.connect(URI!, { serverSelectionTimeoutMS: 5000 });
    model = mongoose.model<BusinessRecord>(BusinessRecord.name, BusinessSchema);
    await model.init();
    repository = new MongoBusinessRepository(model);
    const events = new EventBus();
    events.subscribe(BossAssigned, (event) => { announced.push(event); });
    const clock = new FixedClock();
    ownerOperations = new BusinessService(repository, events, clock);
    supportOperations = new BusinessSupportOperationsService(repository, events, clock);
  });

  after(async () => {
    if (model && ownerIds.length) await model.deleteMany({ ownerId: { $in: ownerIds } });
    await mongoose.disconnect();
  });

  it('writes only the contact, validates owner and version, and returns the same receipt on retry', async () => {
    const owner = createOwner('Contact owner');
    const { business } = await ownerOperations.create(owner.id, draft(), 'business-create-contact');
    const paused = await ownerOperations.pause(owner.id, business.id);
    const input: BusinessSupportOperation = {
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: owner.id, expectedVersion: paused.version,
      change: { kind: 'contact-email', email: '  Support.New@Necto.Test ' },
    };
    await assert.rejects(supportOperations.apply({ ...input, expectedOwnerId: createOwner('Other owner').id }), SupportBusinessNotFoundError);
    await assert.rejects(supportOperations.apply({ ...input, expectedVersion: paused.version - 1 }), SupportBusinessChangedError);

    const receipts = await Promise.all([supportOperations.apply(input), supportOperations.apply(input)]);
    assert.deepEqual(receipts[1], receipts[0]);
    assert.equal(receipts[0].before.contactEmail, 'contact@necto.test');
    assert.equal(receipts[0].after.contactEmail, 'support.new@necto.test');
    assert.equal(receipts[0].after.active, false);
    const updated = await ownerOperations.get(owner.id, business.id);
    assert.equal(updated.version, paused.version + 1);
    assert.equal(updated.supportEmail, 'support.new@necto.test');
    assert.deepEqual(updated.boss, business.boss);
    assert.deepEqual(updated.modules, business.modules);
    assert.deepEqual(await supportOperations.listOwned(owner.id), [receipts[0].after]);
    await assert.rejects(supportOperations.apply({ ...input, change: { kind: 'contact-email', email: 'different@necto.test' } }), SupportBusinessOperationReusedError);
  });

  it('changes the administrator with existing assignment, audit and invitation rules', async () => {
    const owner = createOwner('Administrator owner');
    const { business } = await ownerOperations.create(owner.id, draft(), 'business-create-admin');
    const renamed = await supportOperations.apply({
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: owner.id, expectedVersion: business.version,
      change: { kind: 'business-administrator', name: 'Renamed delegate', email: ' DELEGATE@NECTO.TEST ' },
    });
    assert.equal((await repository.findById(business.id))?.boss.assignmentId, business.boss.assignmentId);
    assert.equal(announced.filter((event) => event.businessId === business.id).length, 1);

    const input: BusinessSupportOperation = {
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: owner.id, expectedVersion: renamed.after.version,
      change: { kind: 'business-administrator', name: 'Replacement', email: 'replacement@necto.test' },
    };
    const changed = await supportOperations.apply(input);
    assert.deepEqual(await supportOperations.apply(input), changed);
    const saved = await model.findById(business.id).lean();
    assert.equal(saved?.boss.email, 'replacement@necto.test');
    assert.notEqual(saved?.boss.assignmentId, business.boss.assignmentId);
    assert.equal(saved?.bossHistory[0].assignmentId, business.boss.assignmentId);
    const bossEvents = announced.filter((event) => event.businessId === business.id);
    assert.equal(bossEvents.length, 2);
    assert.equal(bossEvents[1].replacedAssignmentId, business.boss.assignmentId);
    assert.equal(bossEvents[1].notifyBoss, true);
  });

  it('transfers a legacy self-administered business through a colliding key and retains the receipt through deletion', async () => {
    const owner = createOwner('Original owner');
    const destination = createOwner('New owner');
    const key = 'business-create-transfer';
    const originalDraft = draft(owner);
    const { business } = await ownerOperations.create(owner.id, originalDraft, key);
    await model.updateOne({ _id: business.id }, { $unset: { creationOwnerId: '', creationIdempotencyKey: '' } });
    const destinationBusiness = await ownerOperations.create(destination.id, draft(), key);
    const input: BusinessSupportOperation = {
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: owner.id, expectedVersion: business.version,
      change: { kind: 'transfer-ownership', previousOwnerEmail: owner.email, newOwner: destination },
    };
    const [transferred, replay] = await Promise.all([supportOperations.apply(input), supportOperations.apply(input)]);
    assert.deepEqual(replay, transferred);
    assert.equal(transferred.after.ownerId, destination.id);
    assert.equal(transferred.after.id, business.id);
    assert.deepEqual(transferred.after.administrator, { name: destination.name, email: destination.email });
    assert.equal(await repository.findOwned(owner.id, business.id), null);
    const updated = await ownerOperations.get(destination.id, business.id);
    assert.notEqual(updated.boss.assignmentId, business.boss.assignmentId);
    assert.deepEqual(updated.modules, business.modules);
    assert.equal(updated.address, business.address);
    assert.equal((await ownerOperations.create(destination.id, draft(), key)).business.id, destinationBusiness.business.id);
    await assert.rejects(ownerOperations.create(owner.id, originalDraft, key), BusinessCreationTransferredError);

    await supportOperations.apply({
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: destination.id, expectedVersion: updated.version,
      change: { kind: 'transfer-ownership', previousOwnerEmail: destination.email, newOwner: owner },
    });
    assert.equal((await ownerOperations.create(owner.id, originalDraft, key)).business.id, business.id);
    await ownerOperations.delete(owner.id, business.id, business.name);
    assert.equal(await supportOperations.inspect(business.id), null);
    assert.deepEqual(await supportOperations.apply(input), transferred);
  });

  it('keeps a delegated administrator and rotates the assignment without an invitation on transfer', async () => {
    const owner = createOwner('Original delegate owner');
    const destination = createOwner('New delegate owner');
    const { business } = await ownerOperations.create(owner.id, draft(), 'business-create-delegate');
    const transferred = await supportOperations.apply({
      operationId: randomUUID(), businessId: business.id, expectedOwnerId: owner.id, expectedVersion: business.version,
      change: { kind: 'transfer-ownership', previousOwnerEmail: owner.email, newOwner: destination },
    });
    assert.deepEqual(transferred.after.administrator, DELEGATE);
    const saved = await repository.findOwned(destination.id, business.id);
    assert.notEqual(saved?.boss.assignmentId, business.boss.assignmentId);
    assert.equal((await repository.findAdministered(DELEGATE.email, business.id))?.ownerId, destination.id);
    const bossEvents = announced.filter((event) => event.businessId === business.id);
    assert.equal(bossEvents.length, 2);
    assert.equal(bossEvents[1].replacedAssignmentId, business.boss.assignmentId);
    assert.equal(bossEvents[1].notifyBoss, false);
  });
});
