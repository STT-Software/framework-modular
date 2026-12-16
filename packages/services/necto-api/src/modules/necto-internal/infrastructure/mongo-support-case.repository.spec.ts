import assert from 'node:assert/strict';
import { ConfigService } from '@nestjs/config';
import { SupportAccountEmailService } from '../application/support-account-email.service';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import mongoose, { type Model } from 'mongoose';
import type { BusinessSupportOperations, BusinessSupportReceipt, BusinessSupportSnapshot } from '../../businesses/public';
import { FixedClock } from '../../../platform/time/fixed-clock.spec';
import { SupportBusinessActionsService } from '../application/support-business-actions.service';
import { SupportCasesService } from '../application/support-cases.service';
import {
  SupportActionConflictError, SupportActionPendingError, SupportBusinessChangedError, SupportBusinessConfirmationError,
  SupportBusinessNotFoundError, SupportCaseNotFoundError, SupportCaseResolvedError, SupportClientNotFoundError,
} from '../domain/support-errors';
import { MongoSupportCaseRepository } from './mongo-support-case.repository';
import { SupportCaseRecord, SupportCaseSchema } from './support-case.schema';

const URI = process.env.NECTO_TEST_MONGODB_URI;
const STAFF = { id: new mongoose.Types.ObjectId().toString(), username: 'support', email: 'support@necto.test' };
const CLIENT = { id: new mongoose.Types.ObjectId().toString(), username: 'customer', email: 'customer@necto.test' };
const NEW_OWNER = { id: new mongoose.Types.ObjectId().toString(), username: 'other', email: 'other@necto.test' };
const BUSINESS_ID = new mongoose.Types.ObjectId().toString();

const identities = { findById: async (id: string) => [CLIENT, NEW_OWNER].find((account) => account.id === id) ?? null };

class InterruptedAuditRepository extends MongoSupportCaseRepository {
  private interrupted = false;

  override async completeAction(...args: Parameters<MongoSupportCaseRepository['completeAction']>) {
    if (!this.interrupted) {
      this.interrupted = true;
      throw new Error('Interrupted case history write');
    }
    return super.completeAction(...args);
  }
}

function businessSnapshot(ownerId = CLIENT.id): BusinessSupportSnapshot {
  return {
    id: BUSINESS_ID, ownerId, name: 'Studio', active: true, version: 1, contactEmail: null,
    administrator: { name: CLIENT.username, email: CLIENT.email },
  };
}

describe('Internal support cases (real MongoDB)', { skip: URI ? false : 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  let model: Model<SupportCaseRecord>;
  let cases: SupportCasesService;
  const clock = new FixedClock();

  before(async () => {
    await mongoose.connect(URI!, { serverSelectionTimeoutMS: 5000 });
    model = mongoose.model<SupportCaseRecord>(SupportCaseRecord.name, SupportCaseSchema);
    await model.init();
    cases = new SupportCasesService(new MongoSupportCaseRepository(model), identities, clock);
  });

  after(async () => {
    if (model) await model.deleteMany({ clientId: CLIENT.id });
    await mongoose.disconnect();
  });

  it('persists concurrent notes and records one resolution even if it is retried', async () => {
    const supportCase = await cases.open(STAFF, { clientId: CLIENT.id, type: 'access', subject: 'Account access', note: 'Case opened' });
    assert.equal(supportCase.history[0].kind, 'opened');
    assert.equal(supportCase.history[0].actorUsername, STAFF.username);
    assert.equal(supportCase.history[0].at.toISOString(), clock.now().toISOString());
    assert.ok(!('actorId' in supportCase.history[0]));
    assert.equal((await model.findById(supportCase.id))?.history[0].actorId, STAFF.id);

    clock.advance(1000);
    await Promise.all(['First note', 'Second note'].map((note) => cases.addNote(STAFF, supportCase.id, note)));
    clock.advance(1000);
    const resolutions = await Promise.all([cases.resolve(STAFF, supportCase.id), cases.resolve(STAFF, supportCase.id)]);
    for (const resolution of resolutions) {
      assert.equal(resolution.status, 'resolved');
      assert.equal(resolution.updatedAt.toISOString(), clock.now().toISOString());
      assert.deepEqual(resolution.history.map(({ kind }) => kind), ['opened', 'note', 'note', 'resolved']);
      assert.deepEqual(resolution.history.slice(1, 3).map(({ text }) => text).sort(), ['First note', 'Second note']);
    }
    await assert.rejects(cases.addNote(STAFF, supportCase.id, 'Late note'), SupportCaseResolvedError);
    assert.equal((await model.findById(supportCase.id))?.history.length, 4);
  });

  it('rejects unknown client and case IDs', async () => {
    const missingId = new mongoose.Types.ObjectId().toString();
    await assert.rejects(cases.open(STAFF, { clientId: missingId, type: 'general', subject: 'Help', note: 'Open' }), SupportClientNotFoundError);
    await assert.rejects(cases.addNote(STAFF, missingId, 'Missing'), SupportCaseNotFoundError);
    await assert.rejects(cases.resolve(STAFF, missingId), SupportCaseNotFoundError);
  });

  it('scopes business actions to the open case and verifies the version and name before transferring', async () => {
    const supportCase = await cases.open(STAFF, { clientId: CLIENT.id, type: 'access', subject: 'Account access', note: 'Help requested' });
    const repo = new MongoSupportCaseRepository(model);
    let current = businessSnapshot(NEW_OWNER.id);
    const businesses: BusinessSupportOperations = {
      inspect: async () => current,
      listOwned: async (ownerId) => current.ownerId === ownerId ? [current] : [],
      apply: async () => { throw new Error('Unexpected business write'); },
    };
    const service = new SupportBusinessActionsService(repo, businesses, identities, clock);
    const request = {
      operationId: randomUUID(), businessId: BUSINESS_ID, expectedVersion: 1, kind: 'transfer-ownership' as const,
      newOwnerId: NEW_OWNER.id, confirmName: 'Studio', reason: 'Ownership verified',
    };
    assert.deepEqual(await service.listBusinesses(supportCase.id), { businesses: [] });
    await assert.rejects(service.execute(STAFF, supportCase.id, request), SupportBusinessNotFoundError);

    current = businessSnapshot();
    const result = await service.listBusinesses(supportCase.id);
    assert.equal(result.businesses[0].id, BUSINESS_ID);
    assert.ok(!('ownerId' in result.businesses[0]));
    await assert.rejects(service.execute(STAFF, supportCase.id, { ...request, expectedVersion: 2 }), SupportBusinessChangedError);
    await assert.rejects(service.execute(STAFF, supportCase.id, { ...request, confirmName: 'Wrong' }), SupportBusinessConfirmationError);
    assert.equal((await repo.findById(supportCase.id))?.pendingAction, undefined);
    await cases.resolve(STAFF, supportCase.id);
    await assert.rejects(service.execute(STAFF, supportCase.id, request), SupportCaseResolvedError);
  });

  it('recovers an applied transfer after interruption, preserving the original actor and one history entry', async () => {
    const supportCase = await cases.open(STAFF, { clientId: CLIENT.id, type: 'access', subject: 'Transfer', note: 'Help requested' });
    const repo = new InterruptedAuditRepository(model);
    let current = businessSnapshot();
    let receipt: BusinessSupportReceipt | undefined;
    const businesses: BusinessSupportOperations = {
      inspect: async () => current,
      listOwned: async () => [],
      apply: async (operation) => {
        if (receipt) return receipt;
        assert.equal(operation.expectedOwnerId, CLIENT.id);
        assert.equal(operation.change.kind, 'transfer-ownership');
        assert.equal(operation.change.newOwner.id, NEW_OWNER.id);
        const before = current;
        current = { ...current, ownerId: NEW_OWNER.id, version: 2 };
        receipt = { operationId: operation.operationId, kind: operation.change.kind, before, after: current, appliedAt: clock.now() };
        return receipt;
      },
    };
    const service = new SupportBusinessActionsService(repo, businesses, identities, clock);
    const request = {
      operationId: randomUUID(), businessId: BUSINESS_ID, expectedVersion: 1, kind: 'transfer-ownership' as const,
      newOwnerId: NEW_OWNER.id, confirmName: 'Studio', reason: 'Ownership verified',
    };
    await assert.rejects(service.execute(STAFF, supportCase.id, request), /Interrupted case history write/);
    assert.equal(current.ownerId, NEW_OWNER.id);
    assert.equal((await repo.findById(supportCase.id))?.pendingAction?.operationId, request.operationId);
    await assert.rejects(cases.resolve(STAFF, supportCase.id), SupportActionPendingError);
    await assert.rejects(service.execute(STAFF, supportCase.id, { ...request, reason: 'Different request' }), SupportActionConflictError);

    const [first, second] = await Promise.all([
      service.retry(supportCase.id, request.operationId), service.retry(supportCase.id, request.operationId),
    ]);
    for (const result of [first, second, await service.execute(STAFF, supportCase.id, request)]) {
      assert.equal(result.pendingAction, null);
      assert.deepEqual(result.history.map(({ kind }) => kind), ['opened', 'business-action']);
      const event = result.history[1];
      assert.equal(event.actorUsername, STAFF.username);
      assert.equal(event.text, request.reason);
      assert.deepEqual(event.action, {
        operationId: request.operationId, kind: request.kind, businessId: BUSINESS_ID, businessName: 'Studio',
        from: CLIENT.email, to: NEW_OWNER.email,
      });
    }
    const closed = await cases.resolve(STAFF, supportCase.id);
    assert.equal(closed.status, 'resolved');
    assert.deepEqual(closed.history.map(({ kind }) => kind), ['opened', 'business-action', 'resolved']);
  });

  it('releases a rejected action and allows the case to be resolved', async () => {
    const supportCase = await cases.open(STAFF, { clientId: CLIENT.id, type: 'general', subject: 'Contact address', note: 'Help requested' });
    const repo = new MongoSupportCaseRepository(model);
    const businesses: BusinessSupportOperations = {
      inspect: async () => businessSnapshot(),
      listOwned: async () => [],
      apply: async () => { throw new SupportBusinessChangedError(); },
    };
    const service = new SupportBusinessActionsService(repo, businesses, identities, clock);
    await assert.rejects(service.execute(STAFF, supportCase.id, {
      operationId: randomUUID(), businessId: BUSINESS_ID, expectedVersion: 1, kind: 'contact-email',
      email: 'contact@necto.test', reason: 'Email corrected',
    }), SupportBusinessChangedError);
    assert.equal((await repo.findById(supportCase.id))?.pendingAction, undefined);
    assert.equal((await cases.resolve(STAFF, supportCase.id)).status, 'resolved');
  });

  it('commits one audit and only the owner assignment under concurrent confirmations, with rollback and replay', async () => {
    const item = await cases.open(STAFF, { clientId: CLIENT.id, type: 'access', subject: 'Email', note: 'Identity checked' });
    const repository = new MongoSupportCaseRepository(model);
    const request = { operationId: randomUUID(), newEmail: 'changed@necto.test', reason: 'Owner request' };
    const personal = businessSnapshot();
    const delegated = { ...personal, id: 'delegated', administrator: { name: 'Other', email: NEW_OWNER.email } };
    let code = '';
    let fail = true;
    let assignments = 0;
    const service = new SupportAccountEmailService(repository, {
      checkDestination: async () => CLIENT.email,
      update: async (id, expected, email) => {
        assert.deepEqual([id, expected, email], [CLIENT.id, CLIENT.email, request.newEmail]);
        if (fail) throw new Error('Account changed');
      },
    }, {
      listOwned: async () => [personal, delegated],
      inspect: async () => personal,
      apply: async input => {
        assert.equal(input.businessId, personal.id);
        assert.deepEqual(input.change, { kind: 'business-administrator', name: CLIENT.username, email: request.newEmail });
        assignments++;
        return { operationId: input.operationId, kind: input.change.kind, before: personal, after: personal, appliedAt: clock.now() };
      },
    }, {
      send: async message => {
        code = message.text.match(/\b\d{6}\b/)![0];
        return { messageId: null };
      },
    }, clock, new ConfigService({ OTP_SECRET: 'secret'.repeat(8) }));
    const { operationId } = request;
    await service.request(STAFF, item.id, request);
    const requestedAt = clock.now();
    clock.advance(1000);
    const confirm = () => service.confirm(NEW_OWNER, item.id, { operationId, code });
    await assert.rejects(confirm(), /Account changed/);
    const original = await repository.findById(item.id);
    assert.equal(original?.pendingEmail?.operationId, operationId);
    assert.equal(original?.history.length, 1);
    fail = false;
    await Promise.all([confirm(), confirm(), confirm()]);
    const replay = await confirm();
    assert.equal(replay.pendingEmail, null);
    assert.equal(assignments, 1);
    const saved = await repository.findById(item.id);
    assert.equal(saved?.history.length, 2);
    assert.deepEqual(saved?.history[1], {
      kind: 'account-email-change', actorId: NEW_OWNER.id, actorUsername: NEW_OWNER.username, at: clock.now(),
      text: request.reason, emailChange: {
        operationId, from: CLIENT.email, to: request.newEmail, reason: request.reason, requestedAt,
        requestedBy: STAFF.id, requestedByUsername: STAFF.username, businessIds: [BUSINESS_ID],
      },
    });
    await service.request(STAFF, item.id, { ...request, operationId: randomUUID() });
    await cases.resolve(STAFF, item.id);
    assert.ok(!(await repository.findById(item.id))?.pendingEmail);
  });
});
