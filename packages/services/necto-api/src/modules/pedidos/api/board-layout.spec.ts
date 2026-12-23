import assert from 'node:assert/strict';
import { it } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PedidosOperationService } from '../application/pedidos-operation.service';
import { PedidosWrites } from '../application/pedidos-writes';
import { DEFAULT_BOARD_STAGE_IDS, validateBoardLayout, type OrderBoardColumn } from '../domain/board-layout';
import { ConcurrentPedidosChangeError, InvalidPedidosDataError, PedidosOperationForbiddenError } from '../domain/errors';
import type { PedidosOrderRepository } from '../domain/pedidos-order.repository';
import type { PedidosAddressRepository } from '../domain/pedidos-address.repository';
import type { PedidosPaymentJournalRepository } from '../domain/pedidos-payment-journal.repository';
import { BOSS, BUSINESS_ID, setupPedidos } from '../fakes.spec';
import { SaveBoardLayoutDto } from './dto/pedidos-operation.dto';
import { toPedidosWorkspaceResponse } from './pedidos-operation.response';

const defaults: OrderBoardColumn[] = DEFAULT_BOARD_STAGE_IDS.map(id => ({ id, label: id, color: '#aBc123', isDefault: true }));
const extra = { id: 'col_control-1', label: '  Revisión  ', color: '#112233', isDefault: false };
const columns = [extra, ...defaults];

it('accepts only strict board payloads including nested columns and a nonnegative integer version', () => {
  const invalid = (payload: object) => validateSync(plainToInstance(SaveBoardLayoutDto, payload), {
    whitelist: true, forbidNonWhitelisted: true,
  }).length > 0;
  assert.equal(invalid({ columns, expectedVersion: 0 }), false);
  for (const payload of [
    { columns }, { expectedVersion: 1 }, { columns, expectedVersion: -1 }, { columns, expectedVersion: 0.5 },
    { columns, expectedVersion: '0' }, { columns, expectedVersion: 0, businessId: 'other' },
    { columns: [...defaults, { ...extra, unknown: true }], expectedVersion: 1 },
    { columns: [...defaults, []], expectedVersion: 1 },
  ]) assert.equal(invalid(payload), true);
});

it('keeps column order and immutable stage IDs, trims names and rejects ambiguous or malformed layouts', () => {
  const result = validateBoardLayout(columns);
  assert.deepEqual(result, [{ ...extra, label: 'Revisión' }, ...defaults]);
  assert.equal(extra.label, '  Revisión  ');
  for (const invalid of [
    ...defaults.map(stage => columns.filter(column => column.id !== stage.id)),
    [...columns, { ...defaults[0], label: 'Other' }],
    [...columns, { ...extra, label: 'Other' }],
    [...columns, { ...extra, id: 'col_two', label: 'REVISION' }],
    [{ ...defaults[0], isDefault: false }, ...defaults.slice(1)],
    ...[{ id: 'col_' }, { id: 'col_ABC' }, { id: 'col_' + 'a'.repeat(49) }, { isDefault: true },
      { label: ' ' }, { label: 'x'.repeat(41) }, { color: '#123' }, { color: '#zzzzzz' },
    ].map(patch => [...defaults, { ...extra, ...patch }]),
    [...defaults, ...Array.from({ length: 11 }, (_, i) => ({ ...extra, id: 'col_' + i, label: String(i) }))],
  ]) assert.throws(() => validateBoardLayout(invalid), InvalidPedidosDataError);
});

it('shares the current board with operators but only lets the administrator save the expected version', async () => {
  const base = setupPedidos();
  await base.service.complete(BOSS, BUSINESS_ID);
  const admin = { email: BOSS, businessId: BUSINESS_ID, role: 'admin' as const };
  const operator = { ...admin, email: 'operator@example.test', role: 'operator' as const };
  await base.service.createOperator(BOSS, BUSINESS_ID, { name: 'Operator', email: operator.email, stages: ['dispatch'] });
  const access = {
    async requireSession() {},
    async requireAdministrator(email: string) {
      if (email !== BOSS) throw new PedidosOperationForbiddenError();
    },
    async requireOperator() {},
  };
  const empty = { async findByBusinessId(_businessId: string): Promise<unknown[]> { return []; } };
  const operation = new PedidosOperationService(
    access, base.directory, base.store,
    empty as PedidosOrderRepository, empty as PedidosAddressRepository, empty as PedidosPaymentJournalRepository,
    base.clock, new PedidosWrites(), { run: work => work() }, base.boardLayouts,
  );
  assert.equal((await operation.listWorkspace(admin)).boardLayout, null);
  await assert.rejects(operation.saveBoardLayout(operator, 0, columns), PedidosOperationForbiddenError);
  await assert.rejects(operation.saveBoardLayout({ ...operator, role: 'admin' }, 0, columns), PedidosOperationForbiddenError);
  await assert.rejects(operation.saveBoardLayout(admin, 0, defaults.slice(1)), InvalidPedidosDataError);
  const saved = await operation.saveBoardLayout(admin, 0, columns);
  assert.deepEqual(saved, { version: 1, columns: validateBoardLayout(columns) });
  await assert.rejects(operation.saveBoardLayout(admin, 0, defaults), ConcurrentPedidosChangeError);
  assert.deepEqual(toPedidosWorkspaceResponse(await operation.listWorkspace(operator)).boardLayout, saved);
});
