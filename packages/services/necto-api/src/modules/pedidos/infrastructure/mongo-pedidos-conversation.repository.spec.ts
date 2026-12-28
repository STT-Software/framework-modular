import { scheduleAnalysis, runAnalysis } from '../domain/opportunity';
import { LINK_MODEL, type LinkRecord, LinkSchema, MongoPipelineAppointmentsRepository } from './mongo-pipeline-appointments.repository';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { it } from 'node:test';
import { createConnection } from 'mongoose';
import type { Conversation } from '../domain/conversation';
import { appendMessage, newConversation } from '../domain/conversation-operations';
import { PIPELINE_STAGES } from '../domain/opportunity-types';
import { startOpportunity } from '../domain/opportunity';
import { ConcurrentPedidosChangeError } from '../domain/errors';
import { MongoPedidosConversationRepository } from './mongo-pedidos-conversation.repository';
import {
  CONFIG_MODEL, CONVERSATION_MODEL, ConversationConfigSchema, ConversationSchema, type ConfigRecord,
} from './pedidos-conversation.schema';

const uri = process.env.NECTO_TEST_MONGODB_URI;

it('persists threads, rejects stale/duplicate writes, and isolates contacts and settings in MongoDB', { skip: !uri }, async () => {
  const connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
  const threads = connection.model<Conversation>(CONVERSATION_MODEL, ConversationSchema);
  const configs = connection.model<ConfigRecord>(CONFIG_MODEL, ConversationConfigSchema);
  const links = connection.model<LinkRecord>(LINK_MODEL, LinkSchema);
  const agenda = new MongoPipelineAppointmentsRepository(threads, links);
  const repo = new MongoPedidosConversationRepository(threads, configs);
  const businessId = randomUUID();
  const other = randomUUID();
  try {
    await repo.onModuleInit();
    const now = new Date();
    const input = { channel: 'messenger' as const, phone: '3001234567' };
    const thread = newConversation(businessId, input, now);
    appendMessage(thread, now, { author: 'customer', text: 'Hello' });
    const saved = await repo.save(thread);
    await assert.rejects(repo.save(newConversation(businessId, input, now)), ConcurrentPedidosChangeError);
    await repo.save(newConversation(other, input, now));
    await repo.save(newConversation(businessId, { ...input, channel: 'instagram' }, now));
    assert.equal((await repo.list(businessId)).length, 2);
    assert.equal(await repo.find(other, thread.id), null);
    const found = await repo.findContact(businessId, '+573001234567', 'messenger');
    assert.equal(found?.messages[0].text, 'Hello');
    assert.ok(found);
    const updated = await repo.save({ ...found, starred: true, crmStageOverride: 'customer' });
    assert.equal(updated.version, 2);
    await assert.rejects(repo.save(saved), ConcurrentPedidosChangeError);
    assert.equal((await repo.find(businessId, thread.id))?.crmStageOverride, 'customer');
    const first = await repo.find(businessId, thread.id);
    const second = await repo.findContact(businessId, '+573001234567', 'instagram');
    assert.ok(first && second);
    const orderId = randomUUID();
    startOpportunity(first, now).orderId = orderId;
    startOpportunity(second, now).orderId = orderId;
    const attempts = await Promise.allSettled([repo.save(first), repo.save(second)]);
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
    const winner = (await repo.list(businessId)).find(item => item.opportunities?.length);
    assert.equal(winner?.opportunities?.[0].history[0].at.toISOString(), now.toISOString());
    assert.equal((await repo.findLinkedOrder(businessId, orderId))?.id, winner?.id);
    assert.equal(await repo.findLinkedOrder(other, orderId), null);
    assert.deepEqual(await repo.getAssistance(businessId), { version: 0, enabled: false });
    const enable = { version: 0, enabled: true };
    const updates = await Promise.allSettled([repo.saveAssistance(businessId, enable), repo.saveAssistance(businessId, enable)]);
    assert.equal(updates.filter(entry => entry.status === 'fulfilled').length, 1);
    assert.equal((await repo.getAssistance(other)).enabled, false);
    const opportunityId = winner!.opportunities![0].id;
    const appointmentId = randomUUID();
    const key = { businessId, opportunityId, appointmentId };
    assert.deepEqual(await agenda.openContacts(businessId), [{ opportunityId, phone: '+573001234567' }]);
    await agenda.setLink(key, true, 'admin');
    await agenda.setLink(key, true, 'admin');
    assert.equal((await agenda.links(businessId, [appointmentId])).length, 1);
    assert.deepEqual(await agenda.links(other, [appointmentId]), []);
    assert.ok(!JSON.stringify(await repo.list(businessId)).includes(appointmentId));
    await agenda.setLink(key, false, 'admin');
    assert.deepEqual(await agenda.links(businessId, [appointmentId]), []);
    const draft = { version: 0, stages: PIPELINE_STAGES.map(id => ({ id, label: id, color: '#123456' })) };
    const writes = await Promise.allSettled([repo.saveLayout(businessId, draft), repo.saveLayout(businessId, draft)]);
    assert.equal(writes.filter(write => write.status === 'fulfilled').length, 1);
    await assert.rejects(repo.saveLayout(businessId, draft), ConcurrentPedidosChangeError);
    assert.equal(await repo.getLayout(other), null);
    await configs.updateOne({ businessId: other }, { $set: {
      'config.assistantName': 'Existing', 'config.whatsappConnected': true, 'config.modelName': 'legacy-provider',
    } }, { upsert: true });
    const legacy = await repo.getConfig(other);
    assert.equal(legacy.whatsappConnected, false);
    assert.equal(legacy.modelName, 'local-rules');
    await repo.updateConfig(other, { whatsappNumber: '+573001234567' });
    const stored = await configs.findOne({ businessId: other }).lean();
    assert.equal(stored?.config?.whatsappConnected, false);
    assert.equal(stored?.config?.modelName, 'local-rules');
    assert.equal(stored?.config?.whatsappNumber, '+573001234567');
    const attempted = await repo.updateConfig(other, { whatsappConnected: true, modelName: 'external' });
    assert.equal(attempted.modelName, 'local-rules');
    assert.equal(attempted.whatsappConnected, false);
    assert.equal((await configs.findOne({ businessId: other }).lean())?.config?.whatsappConnected, false);
    await repo.saveLayout(other, draft);
    assert.equal((await repo.getConfig(other)).assistantName, 'Existing');
    await repo.updateConfig(businessId, { assistantName: 'Custom' });
    const result = await repo.updateConfig(businessId, { masterAutoReply: false });
    assert.equal((await repo.getLayout(businessId))?.version, 1);
    assert.equal(result.assistantName, 'Custom');
    assert.deepEqual(await repo.getAssistance(businessId), { version: 1, enabled: true });
    assert.equal(result.masterAutoReply, false);
    assert.equal((await repo.getConfig(other)).masterAutoReply, true);
  } finally {
    try {
      if (connection.readyState === 1) {
        const filter = { businessId: { $in: [businessId, other] } };
        await Promise.all([threads.deleteMany(filter), configs.deleteMany(filter), links.deleteMany(filter)]);
      }
    } finally {
      await connection.close();
    }
  }
});

it('commits a due automation only once and fences disabled configurations in MongoDB', { skip: !uri }, async () => {
  const connection = createConnection(uri!, { serverSelectionTimeoutMS: 5000 });
  const threads = connection.model<Conversation>(CONVERSATION_MODEL, ConversationSchema);
  const configs = connection.model<ConfigRecord>(CONFIG_MODEL, ConversationConfigSchema);
  const repo = new MongoPedidosConversationRepository(threads, configs);
  const businessId = randomUUID();
  try {
    await repo.onModuleInit();
    const settings = await repo.saveAssistance(businessId, {
      version: 0, enabled: true, rules: PIPELINE_STAGES.map(stage => ({ stage, threshold: 'high', phrase: '' })),
    });
    const now = new Date();
    const due = new Date(now.getTime() + 60_000);
    for (const phone of ['3001234544', '3001234545']) {
      const thread = newConversation(businessId, { channel: 'whatsapp', phone }, now);
      startOpportunity(thread, now);
      for (let i = 0; i < 5; i++) appendMessage(thread, now, { author: 'customer', text: 'Ya transferí' });
      scheduleAnalysis(thread, settings);
      await repo.save(thread);
    }
    const jobs = (await repo.dueAnalyses(due)).filter(job => job.businessId === businessId);
    assert.equal(jobs.length, 2);
    const first = (await repo.find(businessId, jobs[0].id))!;
    assert.ok(runAnalysis(first, settings, due));
    const results = await Promise.allSettled([repo.commitAnalysis(first, 1), repo.commitAnalysis(first, 1)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    const saved = await repo.find(businessId, first.id);
    assert.equal(saved?.opportunities?.[0].history.at(-1)?.suggestion?.automated, 'moved');
    assert.equal(saved?.automation, undefined);
    const second = (await repo.find(businessId, jobs[1].id))!;
    assert.ok(runAnalysis(second, settings, due));
    await repo.saveAssistance(businessId, { version: 1, enabled: false });
    await assert.rejects(repo.commitAnalysis(second, 1), ConcurrentPedidosChangeError);
    assert.equal((await repo.find(businessId, second.id))?.version, 1);
  } finally {
    await Promise.all([threads.deleteMany({ businessId }), configs.deleteMany({ businessId })]);
    await connection.close();
  }
});
