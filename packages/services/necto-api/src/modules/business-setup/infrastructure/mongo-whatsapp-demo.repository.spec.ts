import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import mongoose, { type Model } from 'mongoose';
import { applyWhatsAppAction, emptyWhatsAppDemo, WhatsAppDemoConflict } from '../domain/whatsapp-demo';
import { MongoWhatsAppDemoRepository, WhatsAppDemoRecord, WhatsAppDemoSchema } from './mongo-whatsapp-demo.repository';

const uri = process.env.NECTO_TEST_MONGODB_URI;

describe('MongoWhatsAppDemoRepository (real MongoDB)', { skip: uri ? false : 'set NECTO_TEST_MONGODB_URI to run it' }, () => {
  let model: Model<WhatsAppDemoRecord>;
  let repository: MongoWhatsAppDemoRepository;
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  const connected = applyWhatsAppAction(emptyWhatsAppDemo(), { version: 0, action: 'connect' }, ['turnos'], new Date());

  before(async () => {
    await mongoose.connect(uri!, { serverSelectionTimeoutMS: 5000 });
    model = mongoose.model(WhatsAppDemoRecord.name, WhatsAppDemoSchema) as unknown as Model<WhatsAppDemoRecord>;
    await model.init();
    repository = new MongoWhatsAppDemoRepository(model);
  });

  after(async () => {
    if (model) await model.deleteMany({ _id: { $in: ids } });
    await mongoose.disconnect();
  });

  it('isolates businesses and reads dates and template overrides back without extra properties', async () => {
    const [first, other] = ids;
    assert.equal(await repository.find(first), null);
    await repository.save(first, 0, connected);
    const saved = applyWhatsAppAction(connected, {
      version: 1, action: 'save-event', eventId: 'turn-called', enabled: false, text: 'Es tu turno {{codigo}}',
    }, ['turnos'], new Date());
    await repository.save(first, 1, saved);
    assert.deepEqual(await repository.find(first), saved);
    assert.equal(await repository.find(other), null);
  });

  it('allows exactly one writer with the same expected version, including the first write', async () => {
    const id = ids[2];
    const tested = applyWhatsAppAction(connected, { version: 1, action: 'test', eventId: 'turn-called' }, ['turnos'], new Date());
    for (const state of [connected, tested]) {
      const write = () => repository.save(id, state.version - 1, state);
      const attempts = await Promise.allSettled([write(), write()]);
      assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
      assert.ok(attempts.some(result => result.status === 'rejected' && result.reason instanceof WhatsAppDemoConflict));
      assert.deepEqual(await repository.find(id), state);
    }
  });
});
