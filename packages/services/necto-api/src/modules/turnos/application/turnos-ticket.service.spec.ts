import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  InvalidTicketStateError,
  ManualQueueRequiredError,
  NotNextInLineError,
  OperatorBusyError,
  QueueEmptyError,
  QueueHasOpenTurnsError,
  QueueNotFoundError,
  QueuePausedError,
  TicketAlreadyTakenError,
  TicketNotFoundError,
  TurnosInvalidError,
  ViewNotAllowedError,
} from '../domain/errors';
import { BOSS, BUSINESS_ID, LAURA, MATEO, SOFIA, operationWorld, operatorInput } from '../fakes.spec';

const fieldsOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof TurnosInvalidError, `expected an invalid error, got ${String(error)}`);
    return error.fields;
  }
  assert.fail('it should have been refused');
};

describe('creating a turn', () => {
  it('numbers each queue with its prefix and three digits, and each prefix counts on its own', async () => {
    const { issue, caja, recogida } = await operationWorld();
    assert.deepEqual([(await issue(caja.id)).code, (await issue(caja.id)).code, (await issue(recogida.id)).code, (await issue(caja.id)).code], ['P-001', 'P-002', 'R-001', 'P-003']);
  });
  it('keeps the queue name, who created it and the arrival time, and starts waiting', async () => {
    const { issue, caja, clock } = await operationWorld();
    const ticket = await issue(caja.id, { customerName: ' Ana Pérez ', customerPhone: '+57 300 123 4567', customerEmail: 'ANA@X.CO', note: 'Silla de ruedas' });
    assert.deepEqual([ticket.status, ticket.queueName, ticket.createdBy.name, ticket.createdAt.toISOString(), ticket.dayKey], ['waiting', 'Pedidos en caja', 'Laura Gómez', clock.now().toISOString(), '2026-03-04']);
    assert.deepEqual(ticket.customer, { name: 'Ana Pérez', phone: '+573001234567', email: 'ana@x.co' });
    assert.deepEqual(ticket.events.map((event) => event.type), ['created']);
  });
  it('shares one numbering between queues that share a prefix, so no code repeats in the day', async () => {
    const { issue, caja, recogida, service, operator } = await operationWorld();
    await service.saveRules(BUSINESS_ID, { prefixMode: 'fixed', fixedPrefix: 't', dailyReset: true, urgentMinutes: 10, busyLimit: 4, fullLimit: 8 });
    const codes = [(await issue(caja.id)).code, (await issue(recogida.id)).code, (await issue(caja.id)).code];
    assert.deepEqual(codes, ['T-001', 'T-002', 'T-003']);
    assert.ok((await operator(LAURA)).queueIds!.length === 2);
  });
  it('restarts the numbering at midnight of the business, in its time zone, when the rules say so', async () => {
    const { issue, caja, clock } = await operationWorld();
    await issue(caja.id);
    await issue(caja.id);
    // 04:50 UTC is 23:50 of March 4 in Bogotá; ten minutes later it is already March 5 there (but still March 5 04:xx in UTC).
    clock.advance(13 * 3_600_000 + 50 * 60_000);
    assert.equal((await issue(caja.id)).code, 'P-003', '23:50 of the same business day');
    clock.advance(20 * 60_000);
    const next = await issue(caja.id);
    assert.deepEqual([next.code, next.dayKey], ['P-001', '2026-03-05']);
  });
  it('keeps counting across days when the numbering does not restart', async () => {
    const { issue, caja, clock, service } = await operationWorld();
    await service.saveRules(BUSINESS_ID, { prefixMode: 'initial', dailyReset: false, urgentMinutes: 10, busyLimit: 4, fullLimit: 8 });
    await issue(caja.id);
    clock.advance(24 * 3_600_000);
    assert.deepEqual([(await issue(caja.id)).code, (await issue(caja.id)).dayKey], ['P-002', '2026-03-05']);
  });
  it('skips a code that already exists that day (the mode of the numbering changed) instead of repeating it', async () => {
    const { issue, caja, service, tickets } = await operationWorld();
    await issue(caja.id);
    await service.saveRules(BUSINESS_ID, { prefixMode: 'initial', dailyReset: false, urgentMinutes: 10, busyLimit: 4, fullLimit: 8 });
    // The "all days" counter starts at 1, but P-001 is already taken today: the next free one is used.
    assert.equal((await issue(caja.id)).code, 'P-002');
    assert.equal(new Set([...tickets.items.values()].map((ticket) => ticket.code)).size, 2);
  });
  it('asks for the extra fields of the queue: required, typed, and from the list of options', async () => {
    const { issue, caja, service, operator, ticketService } = await operationWorld();
    await service.updateQueue(BUSINESS_ID, caja.id, {
      name: caja.name,
      mode: caja.mode,
      averageMinutes: caja.averageMinutes,
      fields: [
        { id: 'doc', label: 'Documento', type: 'text', required: true },
        { id: 'motivo', label: 'Motivo', type: 'select', options: ['Pago', 'Consulta'], required: true },
        { id: 'edad', label: 'Edad', type: 'number' },
      ],
    });
    const scope = await operator(LAURA);
    assert.deepEqual(Object.keys(await fieldsOf(ticketService.create(scope, caja.id, {}))).sort(), ['answers.doc', 'answers.motivo']);
    assert.deepEqual(Object.keys(await fieldsOf(ticketService.create(scope, caja.id, { answers: { doc: '1', motivo: 'Otro', edad: 'x', extra: 'y' } }))).sort(), ['answers.edad', 'answers.extra', 'answers.motivo']);
    const ticket = await issue(caja.id, { answers: { doc: ' 99 ', motivo: 'Pago', edad: '31' } });
    assert.deepEqual(ticket.answers.map((answer) => [answer.fieldId, answer.label, answer.value]), [['doc', 'Documento', '99'], ['motivo', 'Motivo', 'Pago'], ['edad', 'Edad', 31]]);
  });
  it('refuses a customer with a malformed email or phone, saying which field', async () => {
    const { caja, operator, ticketService } = await operationWorld();
    const fields = await fieldsOf(ticketService.create(await operator(LAURA), caja.id, { customerEmail: 'nope', customerPhone: '12', customerName: 'A', note: 'x'.repeat(400) }));
    assert.deepEqual(Object.keys(fields).sort(), ['customerEmail', 'customerName', 'customerPhone', 'note']);
  });
  it('a paused queue takes no new turns and keeps the ones it has; resuming opens it again', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    const first = await issue(caja.id);
    await ticketService.setQueueStatus(await operator(LAURA), caja.id, 'paused');
    await assert.rejects(issue(caja.id), QueuePausedError);
    assert.equal((await ticketService.get(await operator(LAURA), first.id)).status, 'waiting', 'the existing turn stays');
    const called = await ticketService.call(await operator(LAURA), first.id);
    assert.equal(called.ticket.status, 'attending', 'and can still be attended');
    await ticketService.setQueueStatus(await operator(LAURA), caja.id, 'active');
    assert.equal((await issue(caja.id)).code, 'P-002');
  });
  it('the same clientRequestId creates the turn once and answers the same turn again', async () => {
    const { caja, operator, ticketService, tickets } = await operationWorld();
    const scope = await operator(LAURA);
    const a = await ticketService.create(scope, caja.id, { clientRequestId: 'request-0001' });
    const b = await ticketService.create(scope, caja.id, { clientRequestId: 'request-0001' });
    assert.deepEqual([a.created, b.created, a.ticket.id === b.ticket.id, tickets.items.size], [true, false, true, 1]);
    await assert.rejects(ticketService.create(await operator(LAURA), (await operator(LAURA)).queueIds![1], { clientRequestId: 'request-0001' }), TurnosInvalidError, 'another queue cannot reuse it');
    assert.ok((await fieldsOf(ticketService.create(scope, caja.id, { clientRequestId: 'x' }))).clientRequestId);
  });
  it('gives different numbers to turns created at the same moment', async () => {
    const { caja, operator, ticketService, tickets } = await operationWorld();
    const scope = await operator(LAURA);
    const created = await Promise.all(Array.from({ length: 40 }, () => ticketService.create(scope, caja.id, {})));
    const codes = created.map((result) => result.ticket.code);
    assert.equal(new Set(codes).size, 40, 'no repeated code');
    assert.deepEqual([...codes].sort(), Array.from({ length: 40 }, (_, index) => `P-${String(index + 1).padStart(3, '0')}`).sort());
    assert.equal(tickets.items.size, 40);
  });
  it('the same retried request made many times at once still creates one turn', async () => {
    const { caja, operator, ticketService, tickets } = await operationWorld();
    const scope = await operator(LAURA);
    const results = await Promise.all(Array.from({ length: 10 }, () => ticketService.create(scope, caja.id, { clientRequestId: 'same-click-1' })));
    assert.equal(new Set(results.map((result) => result.ticket.id)).size, 1);
    assert.equal(tickets.items.size, 1);
    assert.equal(results.filter((result) => result.created).length, 1);
  });
});

describe('WhatsApp opt-in when creating a turn', () => {
  it('keeps the phone optional and never interprets contact data or an unchecked box as a permission change', async () => {
    const { issue, caja, decisions } = await operationWorld();
    for (const input of [
      {}, { whatsappConsent: false }, { customerPhone: '300 123-4567' },
      { customerPhone: '+573001234567', whatsappConsent: false },
    ]) assert.equal((await issue(caja.id, input)).whatsappConsent, false);
    assert.deepEqual(decisions, []);
  });

  it('rejects invalid international numbers before numbering or recording a decision', async () => {
    const { issue, caja, decisions, tickets } = await operationWorld();
    for (const customerPhone of [undefined, null, '', '300 123 4567', '+0123456789', '+99912345678', '+57300123', '+1 202 555 0123 ext 1']) {
      const fields = await fieldsOf(issue(caja.id, { customerPhone, whatsappConsent: true }));
      assert.ok(fields.customerPhone);
    }
    assert.equal(tickets.items.size, 0);
    assert.deepEqual(decisions, []);
    assert.equal((await issue(caja.id)).code, 'P-001');
  });

  it('records the decision for the correct business and phone before publishing, once per turn for either role', async () => {
    const { admin, operator, ticketService, hub, caja, decisions } = await operationWorld();
    const seen: number[] = [];
    hub.observeTickets(() => seen.push(decisions.length));
    for (const scope of [await admin(), await operator(LAURA)]) {
      const input = { customerPhone: '+57 (300) 123-4567', whatsappConsent: true, clientRequestId: 'consent-' + scope.role };
      const requests = await Promise.all(Array.from({ length: 4 }, () => ticketService.create(scope, caja.id, input)));
      const { ticket } = requests[0];
      assert.equal(requests.filter(result => result.created).length, 1);
      assert.ok(requests.every(item => item.ticket.id === ticket.id && item.ticket.whatsappConsent));
      assert.deepEqual(decisions.at(-1), {
        businessId: BUSINESS_ID, recipient: { kind: 'phone', value: '+573001234567' },
        decision: 'granted', purpose: 'turnos', reference: ticket.id,
      });
      const again = await ticketService.create(scope, caja.id, { ...input, customerPhone: '+573001234567' });
      assert.equal(again.created, false);
      for (const change of [{ whatsappConsent: false }, { customerPhone: '+12025550123' }]) {
        assert.ok((await fieldsOf(ticketService.create(scope, caja.id, { ...input, ...change }))).clientRequestId);
      }
    }
    assert.equal(decisions.length, 2);
    assert.deepEqual(seen, [1, 2]);
  });

  it('does not attach a later consent to a turn created without it', async () => {
    const { issue, caja, decisions } = await operationWorld();
    const input = { customerPhone: '+12025550123', clientRequestId: 'no-consent-1' };
    await issue(caja.id, input);
    assert.ok((await fieldsOf(issue(caja.id, { ...input, whatsappConsent: true }))).clientRequestId);
    assert.deepEqual(decisions, []);
  });

  it('does not publish or retain a turn if the permission cannot be saved, and allows a retry', async t => {
    const { issue, caja, consent, decisions, tickets, hub } = await operationWorld();
    const events: string[] = [];
    hub.observeTickets(event => events.push(event.type));
    t.mock.method(consent, 'record', async () => { throw new Error('Cannot save permission'); }, { times: 1 });
    const input = { clientRequestId: 'consent-retry', whatsappConsent: true, customerPhone: '+12025550123' };
    await assert.rejects(issue(caja.id, input), /Cannot save permission/);
    assert.equal(tickets.items.size, 0);
    assert.deepEqual(events, []);
    const ticket = await issue(caja.id, input);
    assert.deepEqual(events, ['ticket.created']);
    assert.deepEqual(decisions.map(item => item.reference), [ticket.id]);
  });
});

describe('who may create turns', () => {
  it('an operator creates only in their queues and only with the view; the administrator creates anywhere, under their own identity', async () => {
    const { caja, recogida, operator, admin, ticketService } = await operationWorld();
    await assert.rejects(ticketService.create(await operator(MATEO), caja.id, {}), QueueNotFoundError, 'Mateo does not work in that queue: it does not exist for him');
    assert.equal((await ticketService.create(await operator(MATEO), recogida.id, {})).created, true);
    const byAdmin = await ticketService.create(await admin(), caja.id, {});
    assert.deepEqual([byAdmin.created, byAdmin.ticket.createdBy], [true, { operatorId: 'admin:ana@cafecentral.co', name: 'Ana Gómez' }]);
    await assert.rejects(ticketService.create(await operator(LAURA), 'ghost', {}), QueueNotFoundError);
  });
  it('an operator without the create-turn view cannot, even with queues', async () => {
    const { service, operator, recogida, ticketService } = await operationWorld();
    const state = await service.get(BUSINESS_ID);
    const mateo = state.configuration.operators.find((item) => item.email === MATEO)!;
    await service.updateOperator(BUSINESS_ID, mateo.id, operatorInput(mateo.name, MATEO, [recogida.id], { views: ['my-turns'] }));
    await assert.rejects(ticketService.create(await operator(MATEO), recogida.id, {}), ViewNotAllowedError);
  });
});

describe('reordering a manual line', () => {
  it('moves before another ticket or to the end and only publishes effective changes', async () => {
    const { admin, operator, ticketService, issue, recogida, caja, hub, clock, insights } = await operationWorld();
    const boss = await admin();
    const mateo = await operator(MATEO);
    const first = await issue(recogida.id);
    const other = await issue(caja.id);
    const second = await issue(recogida.id);
    clock.advance(120_000);
    const last = await issue(recogida.id);
    const before = await ticketService.board(boss);
    const events: string[] = [];
    const unsubscribe = hub.subscribe(BUSINESS_ID, (event) => events.push(`${event.type}:${event.queueId}`));
    const line = async () => (await ticketService.list(mateo, { order: 'arrival', statuses: ['waiting'] })).items;
    assert.deepEqual(await ticketService.move(mateo, last.id, first.id), { moved: true });
    assert.deepEqual(await ticketService.move(mateo, last.id, first.id), { moved: false });
    assert.deepEqual(await ticketService.move(boss, first.id, first.id), { moved: false });
    assert.deepEqual(await line(), [last, first, second], 'the entire tickets, including times and events, are unchanged');
    assert.deepEqual((await insights.roomScreen(boss)).upcoming.map((row) => row.ticketId), [last.id, other.id, first.id, second.id]);
    assert.deepEqual(await ticketService.board(boss), before, 'waiting times still measure real arrival');
    assert.deepEqual((await ticketService.forReport(boss, {})).items, [first, other, second, last]);
    assert.deepEqual((await ticketService.list(mateo, {})).items, [last, second, first], 'newest still means newest');
    assert.deepEqual(await ticketService.move(boss, first.id, null), { moved: true });
    assert.deepEqual(await ticketService.move(boss, first.id, null), { moved: false });
    assert.deepEqual(await line(), [last, second, first]);
    unsubscribe();
    assert.deepEqual(events, [`ticket.moved:${recogida.id}`, `ticket.moved:${recogida.id}`]);
    assert.equal((await ticketService.callNext(mateo, recogida.id)).ticket.id, last.id);
    assert.deepEqual(await line(), [second, first]);
  });
  it('orders the whole line before taking a page or the five upcoming tickets', async () => {
    const { admin, issue, recogida, insights, ticketService } = await operationWorld();
    const boss = await admin();
    const ids = [];
    for (let i = 0; i < 7; i++) ids.push((await issue(recogida.id)).id);
    await ticketService.move(boss, ids[6], ids[1]);
    const page = await ticketService.list(boss, { queueId: recogida.id, order: 'arrival', page: 2, pageSize: 2 });
    assert.deepEqual(page.items.map((ticket) => ticket.id), [ids[1], ids[2]]);
    const room = await insights.roomScreen(boss, { ...boss.configuration.roomScreen, mode: 'per-queue', enabled: true }, 'display', recogida.id);
    assert.deepEqual(room.upcoming.map((row) => row.ticketId), [ids[0], ids[6], ids[1], ids[2], ids[3]]);
  });
  it('rejects moves across queues, outside the operator scope or involving turns no longer waiting', async () => {
    const { admin, operator, issue, recogida, caja, ticketService } = await operationWorld();
    const [a, b, other] = [await issue(recogida.id), await issue(recogida.id), await issue(caja.id)];
    const boss = await admin();
    const mateo = await operator(MATEO);
    await assert.rejects(ticketService.move(await operator(SOFIA), a.id, b.id), ViewNotAllowedError);
    await assert.rejects(ticketService.move(mateo, other.id, null), TicketNotFoundError);
    await assert.rejects(ticketService.move(mateo, a.id, other.id), TicketNotFoundError);
    await assert.rejects(ticketService.move(boss, a.id, other.id), TicketNotFoundError);
    await assert.rejects(ticketService.move(boss, other.id, null), ManualQueueRequiredError);
    await ticketService.call(boss, b.id);
    await assert.rejects(ticketService.move(mateo, b.id, null), InvalidTicketStateError);
    await assert.rejects(ticketService.move(mateo, a.id, b.id), InvalidTicketStateError);
    await ticketService.complete(boss, b.id);
    await assert.rejects(ticketService.move(boss, b.id, a.id), InvalidTicketStateError);
  });
  it('uses original arrival again after switching to automatic mode, including the next call after completion', async () => {
    const { admin, issue, recogida, service, ticketService, insights } = await operationWorld();
    const [a, b, c] = [await issue(recogida.id), await issue(recogida.id), await issue(recogida.id)];
    await ticketService.move(await admin(), c.id, a.id);
    await service.updateQueue(BUSINESS_ID, recogida.id, { name: recogida.name, averageMinutes: recogida.averageMinutes, mode: 'auto' });
    const boss = await admin();
    assert.deepEqual((await ticketService.list(boss, { order: 'arrival' })).items, [a, b, c]);
    assert.deepEqual((await insights.roomScreen(boss)).upcoming.map((row) => row.ticketId), [a.id, b.id, c.id]);
    await assert.rejects(ticketService.move(boss, b.id, a.id), ManualQueueRequiredError);
    await assert.rejects(ticketService.call(boss, c.id), NotNextInLineError);
    assert.equal((await ticketService.callNext(boss, recogida.id)).ticket.id, a.id);
    assert.equal((await ticketService.complete(boss, a.id)).next?.id, b.id);
  });
});

describe('calling and attending', () => {
  it('in a manual queue the operator chooses whom to call, and completing does not call anyone', async () => {
    const { issue, recogida, operator, ticketService } = await operationWorld();
    const [first, second, third] = [await issue(recogida.id), await issue(recogida.id), await issue(recogida.id)];
    const laura = await operator(LAURA);
    const called = await ticketService.call(laura, second.id);
    assert.deepEqual([called.applied, called.ticket.status, called.ticket.attendedBy?.name], [true, 'attending', 'Laura Gómez']);
    const done = await ticketService.complete(laura, second.id);
    assert.deepEqual([done.applied, done.ticket.status, done.next], [true, 'completed', null]);
    assert.deepEqual([(await ticketService.get(laura, first.id)).status, (await ticketService.get(laura, third.id)).status], ['waiting', 'waiting']);
  });
  it('in an automatic queue completing a turn calls the next by order of arrival, once', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    const [a, b, c] = [await issue(caja.id), await issue(caja.id), await issue(caja.id)];
    const laura = await operator(LAURA);
    assert.equal((await ticketService.callNext(laura, caja.id)).ticket.id, a.id);
    const done = await ticketService.complete(laura, a.id);
    assert.deepEqual([done.ticket.status, done.next?.id, done.next?.status, done.next?.events.at(-1)?.automatic], ['completed', b.id, 'attending', true]);
    assert.equal((await ticketService.get(laura, c.id)).status, 'waiting');
    const again = await ticketService.complete(laura, a.id);
    assert.deepEqual([again.applied, again.next], [false, null], 'a repeated completion neither changes anything nor calls another turn');
    assert.equal((await ticketService.current(laura))?.id, b.id);
  });
  it('an automatic queue only lets the next in order be called by hand', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    const [a, b] = [await issue(caja.id), await issue(caja.id)];
    const laura = await operator(LAURA);
    await assert.rejects(ticketService.call(laura, b.id), NotNextInLineError);
    assert.equal((await ticketService.call(laura, a.id)).ticket.id, a.id);
  });
  it('recognizes a duplicate call when the automatic queue advanced between reading the ticket and checking the head', async t => {
    const { issue, caja, operator, ticketService, tickets, hub } = await operationWorld();
    const first = await issue(caja.id);
    const next = await issue(caja.id);
    const scope = await operator(LAURA);
    const calls: string[] = [];
    hub.observeTickets(event => {
      if (event.type === 'ticket.called') calls.push(event.ticket!.id);
    });
    const head = tickets.head.bind(tickets);
    let concurrent = true;
    t.mock.method(tickets, 'head', async (businessId: string, queueId: string) => {
      if (concurrent) {
        concurrent = false;
        assert.equal((await ticketService.call(scope, first.id)).applied, true);
      }
      return head(businessId, queueId);
    });
    const repeated = await ticketService.call(scope, first.id);
    assert.equal(repeated.applied, false);
    assert.equal(repeated.ticket.id, first.id);
    assert.deepEqual(calls, [first.id]);
    assert.equal((await ticketService.get(scope, next.id)).status, 'waiting');
  });

  it('an operator can attend one turn per queue and auto-advance only the queue they finish', async () => {
    const { issue, caja, recogida, operator, ticketService, clock } = await operationWorld();
    const laura = await operator(LAURA);
    await assert.rejects(ticketService.callNext(laura, caja.id), QueueEmptyError);
    const [manual, first, second, another] = [await issue(recogida.id), await issue(caja.id), await issue(caja.id), await issue(recogida.id)];
    await ticketService.callNext(laura, caja.id);
    assert.equal(await ticketService.current(laura, recogida.id), null);
    clock.advance(1000);
    await ticketService.callNext(laura, recogida.id);
    assert.equal((await ticketService.current(laura))?.id, manual.id, 'latest call even though it was created first');
    assert.equal((await ticketService.current(laura, caja.id))?.id, first.id);
    assert.equal((await ticketService.current(laura, recogida.id))?.id, manual.id);
    await assert.rejects(ticketService.callNext(laura, caja.id), OperatorBusyError);
    await assert.rejects(ticketService.call(laura, another.id), OperatorBusyError);
    clock.advance(1000);
    const done = await ticketService.complete(laura, first.id);
    assert.equal(done.next?.id, second.id);
    assert.equal((await ticketService.current(laura))?.id, second.id);
    assert.equal((await ticketService.current(laura, recogida.id))?.id, manual.id);
    await ticketService.noShow(laura, second.id);
    assert.equal((await ticketService.current(laura))?.id, manual.id);
  });
  it('current only returns calls in permitted queues, even if a release is still pending', async () => {
    const { issue, caja, recogida, operator, ticketService, clock } = await operationWorld();
    const laura = await operator(LAURA);
    const [first, second] = [await issue(caja.id), await issue(recogida.id)];
    await ticketService.call(laura, first.id);
    clock.advance(1000);
    await ticketService.call(laura, second.id);
    const reduced = { ...laura, queueIds: [caja.id] };
    assert.equal((await ticketService.current(reduced))?.id, first.id);
    await assert.rejects(ticketService.current(reduced, recogida.id), QueueNotFoundError);
    await assert.rejects(ticketService.current(laura, 'unknown'), QueueNotFoundError);
    await assert.rejects(ticketService.current(await operator(SOFIA), caja.id), ViewNotAllowedError);
    assert.equal(await ticketService.current(await operator(MATEO), recogida.id), null);
  });
  it('a repeated call by the same operator answers as done before; another operator gets a conflict', async () => {
    const { issue, recogida, operator, ticketService, service } = await operationWorld();
    const ticket = await issue(recogida.id);
    const laura = await operator(LAURA);
    await ticketService.call(laura, ticket.id);
    const again = await ticketService.call(laura, ticket.id);
    assert.deepEqual([again.applied, again.ticket.events.filter((event) => event.type === 'called').length], [false, 1]);
    await assert.rejects(ticketService.call(await operator(MATEO), ticket.id), TicketAlreadyTakenError);
    assert.ok(service);
  });
  it('two operators calling the same turn at the same moment: exactly one gets it', async () => {
    const { issue, recogida, operator, ticketService, tickets } = await operationWorld();
    const ticket = await issue(recogida.id);
    const [laura, mateo] = await Promise.all([operator(LAURA), operator(MATEO)]);
    const results = await Promise.allSettled([ticketService.call(laura, ticket.id), ticketService.call(mateo, ticket.id)]);
    assert.equal(results.filter((result) => result.status === 'fulfilled' && result.value.applied).length, 1);
    assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
    assert.equal(tickets.items.get(ticket.id)!.events.filter((event) => event.type === 'called').length, 1, 'one call, one event');
  });
  it('two operators taking the next turn at the same moment get different turns', async () => {
    const { issue, caja, operator, ticketService, service } = await operationWorld();
    const state = await service.get(BUSINESS_ID);
    await service.createOperator(BUSINESS_ID, operatorInput('Ana Díaz', 'ana.d@cafecentral.co', [caja.id]));
    assert.ok(state);
    const [a, b] = [await issue(caja.id), await issue(caja.id)];
    const [laura, ana] = await Promise.all([operator(LAURA), operator('ana.d@cafecentral.co')]);
    const results = await Promise.all([ticketService.callNext(laura, caja.id), ticketService.callNext(ana, caja.id)]);
    assert.deepEqual(results.map((result) => result.ticket.id).sort(), [a.id, b.id].sort());
  });
  it('the same completion sent at once completes the turn once and calls only one next turn', async () => {
    const { issue, caja, operator, ticketService, tickets } = await operationWorld();
    const [a] = [await issue(caja.id), await issue(caja.id), await issue(caja.id)];
    const laura = await operator(LAURA);
    await ticketService.callNext(laura, caja.id);
    const results = await Promise.all(Array.from({ length: 6 }, () => ticketService.complete(laura, a.id)));
    assert.equal(results.filter((result) => result.applied).length, 1);
    assert.equal([...tickets.items.values()].filter((ticket) => ticket.status === 'attending').length, 1, 'only one next turn was called');
    assert.equal(tickets.items.get(a.id)!.events.filter((event) => event.type === 'completed').length, 1);
  });
  it('two operators completing their turns together each take a different next one', async () => {
    const { issue, caja, operator, ticketService, service } = await operationWorld();
    await service.createOperator(BUSINESS_ID, operatorInput('Ana Díaz', 'ana.d@cafecentral.co', [caja.id]));
    const turns = [await issue(caja.id), await issue(caja.id), await issue(caja.id), await issue(caja.id)];
    const [laura, ana] = [await operator(LAURA), await operator('ana.d@cafecentral.co')];
    await ticketService.callNext(laura, caja.id);
    await ticketService.callNext(ana, caja.id);
    const [x, y] = await Promise.all([ticketService.complete(laura, turns[0].id), ticketService.complete(ana, turns[1].id)]);
    assert.deepEqual([x.next?.id, y.next?.id].sort(), [turns[2].id, turns[3].id].sort());
  });
  it('refuses to complete a turn that is not in attention, and to touch one another operator is attending', async () => {
    const { issue, recogida, operator, ticketService } = await operationWorld();
    const ticket = await issue(recogida.id);
    await assert.rejects(ticketService.complete(await operator(LAURA), ticket.id), InvalidTicketStateError);
    await assert.rejects(ticketService.noShow(await operator(LAURA), ticket.id), InvalidTicketStateError);
    await ticketService.call(await operator(LAURA), ticket.id);
    await assert.rejects(ticketService.complete(await operator(MATEO), ticket.id), TicketAlreadyTakenError);
    await assert.rejects(ticketService.cancel(await operator(MATEO), ticket.id, null), TicketAlreadyTakenError);
  });
  it('cancels a waiting turn, or the one in attention, with a reason; repeating it changes nothing', async () => {
    const { issue, recogida, operator, ticketService } = await operationWorld();
    const [a, b] = [await issue(recogida.id), await issue(recogida.id)];
    const laura = await operator(LAURA);
    const cancelled = await ticketService.cancel(laura, a.id, '  Se fue  ');
    assert.deepEqual([cancelled.applied, cancelled.ticket.status, cancelled.ticket.cancelReason], [true, 'cancelled', 'Se fue']);
    assert.equal((await ticketService.cancel(laura, a.id, null)).applied, false);
    await ticketService.call(laura, b.id);
    assert.equal((await ticketService.cancel(laura, b.id, null)).ticket.status, 'cancelled');
    assert.equal((await ticketService.current(laura)), null);
  });
  it('marks the person called as absent, and a completed turn cannot become absent', async () => {
    const { issue, recogida, operator, ticketService } = await operationWorld();
    const [a, b] = [await issue(recogida.id), await issue(recogida.id)];
    const laura = await operator(LAURA);
    await ticketService.call(laura, a.id);
    assert.equal((await ticketService.noShow(laura, a.id)).ticket.status, 'no-show');
    assert.equal((await ticketService.noShow(laura, a.id)).applied, false);
    await ticketService.call(laura, b.id);
    await ticketService.complete(laura, b.id);
    await assert.rejects(ticketService.noShow(laura, b.id), InvalidTicketStateError);
    await assert.rejects(ticketService.cancel(laura, b.id, null), InvalidTicketStateError);
  });
  it('keeps the whole history of a turn, in order, with who did each thing', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    const ticket = await issue(caja.id);
    const laura = await operator(LAURA);
    await ticketService.callNext(laura, caja.id);
    const done = await ticketService.complete(laura, ticket.id);
    assert.deepEqual(done.ticket.events.map((event) => [event.type, event.by.name]), [['created', 'Laura Gómez'], ['called', 'Laura Gómez'], ['completed', 'Laura Gómez']]);
  });
  it('the queues of other operators do not exist for you: calling or reading their turns answers not found', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    const ticket = await issue(caja.id);
    const mateo = await operator(MATEO);
    await assert.rejects(ticketService.get(mateo, ticket.id), TicketNotFoundError);
    await assert.rejects(ticketService.call(mateo, ticket.id), TicketNotFoundError);
    await assert.rejects(ticketService.complete(mateo, ticket.id), TicketNotFoundError);
    await assert.rejects(ticketService.callNext(mateo, caja.id), QueueNotFoundError);
    await assert.rejects(ticketService.get(mateo, 'nope'), TicketNotFoundError);
  });
  it('an operator without the my-turns view cannot attend', async () => {
    const { issue, caja, operator, ticketService } = await operationWorld();
    await issue(caja.id);
    await assert.rejects(ticketService.callNext(await operator(SOFIA), caja.id), ViewNotAllowedError);
  });
  it('the administrator attends independently in each queue and sees only their own with "mine"', async () => {
    const { issue, caja, recogida, operator, admin, ticketService } = await operationWorld();
    const [a, b, c] = [await issue(caja.id), await issue(recogida.id), await issue(caja.id)];
    const boss = await admin();
    const called = await ticketService.call(boss, a.id);
    assert.deepEqual([called.ticket.attendedBy, called.applied], [{ operatorId: 'admin:ana@cafecentral.co', name: 'Ana Gómez' }, true]);
    await ticketService.call(boss, b.id);
    await assert.rejects(ticketService.call(boss, c.id), OperatorBusyError);
    await assert.rejects(ticketService.call(await operator(LAURA), a.id), TicketAlreadyTakenError, 'an operator cannot take what the administrator is attending');
    assert.equal((await ticketService.current(boss, caja.id))?.id, a.id);
    assert.deepEqual((await ticketService.list(boss, { mine: true })).items.map((ticket) => ticket.id), [b.id, a.id]);
    const done = await ticketService.complete(boss, a.id);
    assert.deepEqual([done.ticket.status, done.next?.id, done.next?.attendedBy?.operatorId], ['completed', c.id, 'admin:ana@cafecentral.co']);
    await ticketService.complete(boss, c.id);
    assert.equal((await ticketService.current(boss))?.id, b.id);
    assert.equal((await ticketService.cancel(boss, b.id, null)).ticket.status, 'cancelled');
  });
});

describe('looking for turns', () => {
  async function busyDay() {
    const world = await operationWorld();
    const { issue, caja, recogida, operator, ticketService, clock } = world;
    const ana = await issue(recogida.id, { customerName: 'Ana Pérez', customerPhone: '+573001112233' });
    clock.advance(60_000);
    const luis = await issue(caja.id, { customerName: 'Luis Mora', customerEmail: 'luis@x.co' });
    clock.advance(60_000);
    const pedro = await issue(recogida.id, { customerName: 'Pedro Ríos' });
    const laura = await operator(LAURA);
    await ticketService.call(laura, ana.id);
    await ticketService.complete(laura, ana.id);
    return { ...world, ana, luis, pedro };
  }
  it('filters by status and queue, newest first by default or by order of arrival', async () => {
    const { operator, ticketService, ana, luis, pedro, recogida } = await busyDay();
    const laura = await operator(LAURA);
    assert.deepEqual((await ticketService.list(laura, {})).items.map((ticket) => ticket.id), [pedro.id, luis.id, ana.id]);
    assert.deepEqual((await ticketService.list(laura, { order: 'arrival' })).items.map((ticket) => ticket.id), [ana.id, luis.id, pedro.id]);
    assert.deepEqual((await ticketService.list(laura, { statuses: ['waiting'] })).items.map((ticket) => ticket.id), [pedro.id, luis.id]);
    assert.deepEqual((await ticketService.list(laura, { statuses: ['completed', 'cancelled'] })).items.map((ticket) => ticket.id), [ana.id]);
    assert.deepEqual((await ticketService.list(laura, { queueId: recogida.id })).items.map((ticket) => ticket.id), [pedro.id, ana.id]);
  });
  it('searches the code, the name, the phone and the email, ignoring case', async () => {
    const { operator, ticketService, ana, luis, pedro } = await busyDay();
    const laura = await operator(LAURA);
    const found = async (search: string) => (await ticketService.list(laura, { search })).items.map((ticket) => ticket.id);
    assert.deepEqual(await found('r-001'), [ana.id]);
    assert.deepEqual(await found('P-001'), [luis.id]);
    assert.deepEqual(await found('RÍOS'), [pedro.id]);
    assert.deepEqual(await found('1112233'), [ana.id]);
    assert.deepEqual(await found('luis@x'), [luis.id]);
    assert.deepEqual(await found('nadie'), []);
  });
  it('filters by day, in the time zone of the business, and by the turns the operator called', async () => {
    const { operator, ticketService, ana } = await busyDay();
    const laura = await operator(LAURA);
    assert.equal((await ticketService.list(laura, { preset: 'today' })).total, 3);
    assert.equal((await ticketService.list(laura, { preset: 'yesterday' })).total, 0);
    assert.deepEqual((await ticketService.list(laura, { mine: true })).items.map((ticket) => ticket.id), [ana.id]);
  });
  it('paginates and refuses bad filters, saying which', async () => {
    const { operator, ticketService } = await busyDay();
    const laura = await operator(LAURA);
    const page = await ticketService.list(laura, { pageSize: 2, page: 2, order: 'arrival' });
    assert.deepEqual([page.items.length, page.total, page.page, page.pageSize], [1, 3, 2, 2]);
    assert.ok((await fieldsOf(ticketService.list(laura, { statuses: ['done'] }))).status);
    assert.ok((await fieldsOf(ticketService.list(laura, { order: 'sideways' }))).order);
    assert.ok((await fieldsOf(ticketService.list(laura, { pageSize: 1000 }))).pageSize);
    assert.ok((await fieldsOf(ticketService.list(laura, { page: 0 }))).page);
    assert.ok((await fieldsOf(ticketService.list(laura, { from: '2026-03-04' }))).to);
  });
  it('an operator sees only the turns of their queues; the administrator sees all and can filter by operator', async () => {
    const { operator, admin, ticketService, ana, luis, pedro } = await busyDay();
    assert.deepEqual((await ticketService.list(await operator(MATEO), {})).items.map((ticket) => ticket.id), [pedro.id, ana.id], 'only the manual queue he works in');
    assert.deepEqual((await ticketService.list(await admin(), { order: 'arrival' })).items.map((ticket) => ticket.id), [ana.id, luis.id, pedro.id]);
    assert.deepEqual((await ticketService.list(await admin(), { operatorId: (await operator(LAURA)).operator!.id })).items.map((ticket) => ticket.id), [ana.id]);
    assert.ok((await fieldsOf(ticketService.list(await operator(MATEO), { queueId: luis.queueId }))).queueId, 'asking for another queue is refused');
  });
  it('another business never shows up in a list', async () => {
    const { operator, ticketService, directory, service, tickets } = await busyDay();
    const others = await service.get(BUSINESS_ID);
    assert.ok(others);
    directory.set({ ...directory.businesses.get(BUSINESS_ID)!, id: 'c'.repeat(24), name: 'Otro', boss: { assignmentId: 'x', name: 'Otro', email: 'otro@x.co' } });
    const before = tickets.items.size;
    const scope = await operator(LAURA);
    assert.equal((await ticketService.list({ ...scope, businessId: 'c'.repeat(24) }, {})).total, 0);
    assert.equal(tickets.items.size, before);
  });
  it('report: reads the same filters and says when it was cut', async () => {
    const { admin, ticketService } = await busyDay();
    const report = await ticketService.forReport(await admin(), { statuses: ['waiting'] });
    assert.deepEqual([report.items.length, report.truncated], [2, false]);
    assert.deepEqual(report.items.map((ticket) => ticket.code), ['P-001', 'R-002'], 'oldest first');
  });
});

describe('pausing queues and permissions that change', () => {
  it('an operator pauses only the queues they work in and only with the queues view; the administrator pauses any', async () => {
    const { caja, recogida, operator, admin, ticketService } = await operationWorld();
    await assert.rejects(ticketService.setQueueStatus(await operator(MATEO), recogida.id, 'paused'), ViewNotAllowedError);
    await assert.rejects(ticketService.setQueueStatus(await operator(LAURA), 'ghost', 'paused'), QueueNotFoundError);
    assert.equal((await ticketService.setQueueStatus(await admin(), caja.id, 'paused')).status, 'paused');
    assert.equal((await ticketService.setQueueStatus(await admin(), caja.id, 'paused')).status, 'paused', 'repeating changes nothing');
    assert.equal((await ticketService.setQueueStatus(await operator(LAURA), caja.id, 'active')).status, 'active');
  });
  it('pausing a queue does not clear that the configuration is ready', async () => {
    const { caja, admin, ticketService, service } = await operationWorld();
    await service.complete(BUSINESS_ID);
    await ticketService.setQueueStatus(await admin(), caja.id, 'paused');
    assert.ok((await service.get(BUSINESS_ID)).configuration.readyAt, 'it is an operational switch, not an edit of the configuration');
  });
  it('a queue with turns waiting or in attention cannot be deleted; once they are finished it can', async () => {
    const { issue, caja, recogida, service, operator, ticketService } = await operationWorld();
    const ticket = await issue(recogida.id);
    await assert.rejects(service.deleteQueue(BUSINESS_ID, recogida.id, []), QueueHasOpenTurnsError);
    await ticketService.cancel(await operator(LAURA), ticket.id, null);
    const state = await service.deleteQueue(BUSINESS_ID, recogida.id, [{ operatorId: (await service.get(BUSINESS_ID)).configuration.operators.find((item) => item.email === MATEO)!.id, queueId: caja.id }]);
    assert.ok(!state.configuration.queues.some((queue) => queue.id === recogida.id));
  });
  it('returns only the turns in revoked queues, including all remaining calls if access is removed', async () => {
    const { issue, caja, recogida, service, operator, ticketService, tickets, hub, clock } = await operationWorld();
    const laura = await operator(LAURA);
    const { operatorId, name } = laura.actor;
    const [a, b, other] = [await issue(caja.id), await issue(recogida.id), await issue(recogida.id)];
    await ticketService.call(laura, a.id);
    clock.advance(1000);
    await ticketService.call(laura, b.id);
    await ticketService.call(await operator(MATEO), other.id);
    const released: string[] = [];
    const unsubscribe = hub.subscribe(BUSINESS_ID, (event) => {
      if (event.type === 'ticket.released') released.push(event.ticket!.id);
    });
    await service.updateOperator(BUSINESS_ID, operatorId, operatorInput(name, LAURA, [recogida.id]));
    assert.deepEqual(released, [a.id], 'only the older call lost permission');
    assert.equal(tickets.items.get(a.id)?.status, 'waiting');
    assert.equal(tickets.items.get(b.id)?.status, 'attending');
    await service.updateOperator(BUSINESS_ID, operatorId, operatorInput(name, LAURA, [caja.id, recogida.id]));
    await ticketService.call(await operator(LAURA), a.id);
    released.length = 0;
    await service.deleteOperator(BUSINESS_ID, operatorId);
    assert.deepEqual(released.sort(), [a.id, b.id].sort());
    assert.equal(tickets.items.get(other.id)?.status, 'attending');
    assert.deepEqual(await ticketService.releaseIfUnauthorized(BUSINESS_ID, operatorId), [], 'retry is a no-op');
    unsubscribe();
  });
  it('switching an operator off, or removing them, gives the turn they were attending back to the line, in its place', async () => {
    const { issue, recogida, service, operator, ticketService, tickets } = await operationWorld();
    const [first, second] = [await issue(recogida.id), await issue(recogida.id)];
    const mateo = await operator(MATEO);
    await ticketService.call(mateo, first.id);
    const record = (await service.get(BUSINESS_ID)).configuration.operators.find((item) => item.email === MATEO)!;
    await service.updateOperator(BUSINESS_ID, record.id, operatorInput(record.name, MATEO, record.queueIds, { status: 'inactive' }));
    const released = tickets.items.get(first.id)!;
    assert.deepEqual([released.status, released.attendedBy, released.events.at(-1)?.type], ['waiting', null, 'released']);
    const head = await tickets.head(BUSINESS_ID, recogida.id);
    assert.equal(head?.id, first.id, 'it goes back to the front: it arrived first');
    assert.ok(second);
  });
  it('taking the turns view away from an operator who is attending releases their turn too', async () => {
    const { issue, recogida, service, operator, ticketService, tickets } = await operationWorld();
    const ticket = await issue(recogida.id);
    await ticketService.call(await operator(MATEO), ticket.id);
    const record = (await service.get(BUSINESS_ID)).configuration.operators.find((item) => item.email === MATEO)!;
    await service.updateOperator(BUSINESS_ID, record.id, operatorInput(record.name, MATEO, record.queueIds, { views: ['home', 'create-turn'] }));
    assert.equal(tickets.items.get(ticket.id)!.status, 'waiting');
    await assert.rejects(ticketService.callNext(await operator(MATEO, ['home', 'create-turn']).catch(() => operator(MATEO)), recogida.id), ViewNotAllowedError);
  });
  it('is applied to a scope read before: a change made after is seen on the next request', async () => {
    const { issue, recogida, service, operator, ticketService } = await operationWorld();
    await issue(recogida.id);
    const before = await operator(MATEO);
    assert.ok((await ticketService.list(before, {})).total === 1);
    const record = (await service.get(BUSINESS_ID)).configuration.operators.find((item) => item.email === MATEO)!;
    await service.updateOperator(BUSINESS_ID, record.id, operatorInput(record.name, MATEO, record.queueIds, { views: ['home'] }));
    await assert.rejects(operator(MATEO, ['my-turns']), ViewNotAllowedError);
    assert.ok((await operator(MATEO, ['home'])).views.includes('home'));
    assert.equal(BOSS.includes('@'), true);
  });
});
