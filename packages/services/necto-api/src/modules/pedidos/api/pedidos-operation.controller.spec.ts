import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RequestMethod } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { validationExceptionFactory } from '../../../platform/errors/validation-exception.factory';
import { AuthenticationGuard } from '../../../platform/security/authentication.guard';
import { BusinessAdminGuard } from '../../business-access/api/business-admin.guards';
import type {
  PedidosCustomerAddress,
  PedidosOrder,
  PedidosPaymentJournalEntry,
} from '../domain/order';
import {
  CancelPedidosOrderDto,
  CloseOrderDeliveryDto,
  CreatePedidosOrderDto,
  OpenIncidentDto,
  ResolveIncidentDto,
  RecordDeliveryFailureDto,
  RecordOrderPaymentDto,
  SchedulePedidosOrderDto,
  TransitionPedidosOrderDto,
  UpdateOrderLogisticsDto,
  UpsertCustomerAddressDto,
} from './dto/pedidos-operation.dto';
import { PedidosOperationController } from './pedidos-operation.controller';
import {
  toPedidosCustomerAddressResponse,
  toPedidosOrderResponse,
  toPedidosPaymentJournalResponse,
  toPedidosWorkspaceResponse,
} from './pedidos-operation.response';

const guardsOf = (target: object): unknown[] => Reflect.getMetadata('__guards__', target) ?? [];
const pathOf = (target: object): string => Reflect.getMetadata('path', target);
const methodOf = (target: object): string => RequestMethod[Reflect.getMetadata('method', target)];
const httpCodeOf = (target: object): number | undefined => Reflect.getMetadata('__httpCode__', target);
const routesOf = (controller: { prototype: object }) =>
  Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor' && name !== 'caller')
    .map((name) => {
      const handler = (controller.prototype as Record<string, object>)[name];
      return `${methodOf(handler)} ${pathOf(handler)}`;
    })
    .sort();

async function checkDto<T extends object>(type: new () => T, body: Record<string, unknown>) {
  const dto = plainToInstance(type, body);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  const fields = (validationExceptionFactory(errors).getResponse() as { fields: Record<string, string[]> }).fields;
  return { dto, errors, fields };
}

describe('PedidosOperationController routes and guards', () => {
  it('guards with BusinessAdminOnly and exposes unified operation endpoints', () => {
    assert.deepEqual(guardsOf(PedidosOperationController), [AuthenticationGuard, BusinessAdminGuard]);
    assert.equal(pathOf(PedidosOperationController), 'pedidos/businesses/:businessId/operation/:role');
    assert.equal(httpCodeOf(PedidosOperationController.prototype.createOrder), 201);
    assert.equal(httpCodeOf(PedidosOperationController.prototype.closeDelivery), 200);
    assert.equal(httpCodeOf(PedidosOperationController.prototype.recordPayment), 200);
    assert.equal(httpCodeOf(PedidosOperationController.prototype.recordDeliveryFailure), 200);
    assert.equal(httpCodeOf(PedidosOperationController.prototype.cancelOrder), 200);

    assert.deepEqual(routesOf(PedidosOperationController), [
      'GET /',
      'GET addresses',
      'GET incidents',
      'GET incidents/:incidentId',
      'GET journal',
      'GET orders',
      'GET orders/:orderId',
      'GET orders/creation-status',
      'PATCH incidents/:incidentId/open',
      'PATCH orders/:orderId/logistics',
      'PATCH orders/:orderId/schedule',
      'PATCH orders/:orderId/stage',
      'POST incidents/:incidentId/resolve',
      'POST orders',
      'POST orders/:orderId/cancel',
      'POST orders/:orderId/close-delivery',
      'POST orders/:orderId/delivery-failures',
      'POST orders/:orderId/payment',
      'PUT addresses',
      'PUT board-layout',
    ]);
  });
});

describe('Pedidos operation DTO validation', () => {
  it('requires a version, validates resolution fields and rejects client-supplied audit data', async () => {
    const valid = { expectedVersion: 1, resolution: 'date', retryDate: '2030-04-12', recipientName: 'Ana', notes: 'Call at noon' };
    assert.equal((await checkDto(ResolveIncidentDto, valid)).errors.length, 0);
    assert.ok((await checkDto(OpenIncidentDto, {})).fields.expectedVersion);
    assert.ok((await checkDto(OpenIncidentDto, { expectedVersion: 1, status: 'open' })).errors.length);
    for (const change of [
      { expectedVersion: 0 }, { resolution: 'unknown' }, { notes: 'short' }, { notes: 'x'.repeat(51) },
      { recipientName: 'Jo' }, { resolvedBy: 'external' }, { retryDate: '2030-02-30' },
      { resolution: 'new_address' }, { resolution: 'change_city' }, { recipientPhone: null },
    ]) assert.ok((await checkDto(ResolveIncidentDto, { ...valid, ...change })).errors.length);
  });

  it('validates CreatePedidosOrderDto and rejects non-whitelisted fields', async () => {
    const valid = {
      customerName: 'Laura',
      customerPhone: '+57 300 111 2233',
      items: [{ name: 'Americano', quantity: 2, unitPrice: 8000 }],
      modality: 'delivery',
      address: { street: 'Calle 1 # 2-3' },
      paymentMethod: 'cod',
    };
    assert.deepEqual((await checkDto(CreatePedidosOrderDto, valid)).errors, []);
    assert.ok((await checkDto(CreatePedidosOrderDto, { ...valid, items: [] })).fields.items);
    assert.ok((await checkDto(CreatePedidosOrderDto, { ...valid, modality: 'drone' })).fields.modality);
    assert.ok((await checkDto(CreatePedidosOrderDto, { ...valid, total: 1 })).errors.length > 0);
  });

  it('validates stage, logistics, schedule, failure, closing, payment, cancel, and address DTOs', async () => {
    assert.deepEqual(
      (await checkDto(TransitionPedidosOrderDto, { expectedVersion: 1, toStage: 'confirmed' })).errors,
      [],
    );
    assert.ok((await checkDto(TransitionPedidosOrderDto, { expectedVersion: 0, toStage: 'nope' })).errors.length > 0);

    assert.deepEqual(
      (await checkDto(UpdateOrderLogisticsDto, { expectedVersion: 2, carrier: 'servientrega', trackingNumber: null }))
        .errors,
      [],
    );

    assert.deepEqual(
      (await checkDto(SchedulePedidosOrderDto, { expectedVersion: 1, scheduledFor: '2026-06-20T12:00:00.000Z' }))
        .errors,
      [],
    );
    assert.deepEqual((await checkDto(SchedulePedidosOrderDto, { expectedVersion: 1, scheduledFor: null })).errors, []);
    assert.ok(
      (await checkDto(SchedulePedidosOrderDto, { expectedVersion: 1, scheduledFor: 'not-a-date' })).fields.scheduledFor,
    );

    assert.deepEqual(
      (
        await checkDto(RecordDeliveryFailureDto, {
          expectedVersion: 3,
          motive: 'no_answer',
          outcome: 'retry',
          returnStatus: 'pending_return',
        })
      ).errors,
      [],
    );
    assert.ok(
      (await checkDto(RecordDeliveryFailureDto, { expectedVersion: 3, motive: 'alien', outcome: 'retry' })).fields.motive,
    );

    assert.deepEqual(
      (await checkDto(CloseOrderDeliveryDto, { expectedVersion: 4, receivedAmount: 50000 })).errors,
      [],
    );
    assert.ok((await checkDto(CloseOrderDeliveryDto, { expectedVersion: 4, receivedAmount: -5 })).fields.receivedAmount);

    assert.deepEqual(
      (await checkDto(RecordOrderPaymentDto, { expectedVersion: 2, paid: true, paymentMethod: 'transfer' })).errors,
      [],
    );

    assert.deepEqual(
      (await checkDto(CancelPedidosOrderDto, { expectedVersion: 2, cause: 'other', reason: 'Duplicate' })).errors,
      [],
    );
    assert.ok((await checkDto(CancelPedidosOrderDto, { expectedVersion: 2, cause: 'unknown' })).fields.cause);

    assert.deepEqual(
      (
        await checkDto(UpsertCustomerAddressDto, {
          phone: '+57 300 111 2233',
          customerName: 'Laura',
          address: { street: 'Calle 10' },
        })
      ).errors,
      [],
    );
  });
});

describe('Pedidos operation response serializers', () => {
  it('strips internal persistence fields and serializes dates as ISO strings', () => {
    const now = new Date('2026-06-10T15:00:00.000Z');
    const order = {
      _id: 'mongo-object-id',
      id: 'ord-1',
      businessId: 'biz-1',
      code: 'P-001',
      version: 2,
      configVersion: 1,
      currency: 'COP',
      customerName: 'Laura',
      customerPhone: '+57 300 111 2233',
      normalizedPhone: '573001112233',
      items: [{ id: 'it-1', name: 'Latte', quantity: 1, unitPrice: 10000 }],
      extraCharges: [],
      shippingFee: 0,
      subtotal: 10000,
      total: 10000,
      modality: 'pickup' as const,
      paymentMethod: 'cash' as const,
      paid: true,
      paymentClosing: {
        receiptReference: 'COB-0001',
        expectedAmount: 10000,
        receivedAmount: 10000,
        changeAmount: 0,
        balance: 0,
        currency: 'COP',
        recipientName: 'Laura',
        closedBy: 'Ana',
        cashCustodian: 'Ana',
        closedAt: now,
        idempotencyKey: 'secret-close-key',
      },
      channel: 'operator' as const,
      stage: 'delivered' as const,
      scheduledFor: null,
      urgent: false,
      deliveryAttempts: [],
      statusHistory: [{ id: 'sh-1', stage: 'new' as const, label: 'Order created', at: now, operator: 'Ana' }],
      operatorTrail: [{ id: 'ot-1', operator: 'Ana', action: 'Created', at: now }],
      deliveredAt: now,
      createdAt: now,
      updatedAt: now,
      idempotencyKey: 'secret-create-key',
      idempotencyFingerprint: 'secret-fingerprint',
    } as PedidosOrder & { _id: string };

    const address = {
      _id: 'mongo-addr-id',
      id: 'addr-1',
      businessId: 'biz-1',
      phone: '+57 300 111 2233',
      normalizedPhone: '573001112233',
      customerName: 'Laura',
      address: { street: 'Calle 10' },
      normalizedStreet: 'calle 10',
      createdAt: now,
      updatedAt: now,
    } as PedidosCustomerAddress & { _id: string };

    const journal = {
      _id: 'mongo-journal-id',
      id: 'j-1',
      reference: 'COB-0001',
      businessId: 'biz-1',
      orderId: 'ord-1',
      orderCode: 'P-001',
      orderVersion: 2,
      direction: 'in' as const,
      instrument: 'cash' as const,
      currency: 'COP',
      expectedAmount: 10000,
      receivedAmount: 10000,
      changeAmount: 0,
      netAmount: 10000,
      balanceAfter: 0,
      recipientName: 'Laura',
      actorName: 'Ana',
      actorEmail: 'ana@cafe.co',
      cashCustodian: 'Ana',
      idempotencyKey: 'secret-journal-key',
      idempotencyFingerprint: 'secret-journal-fp',
      createdAt: now,
    } as PedidosPaymentJournalEntry & { _id: string };

    const orderJson = JSON.stringify(toPedidosOrderResponse(order));
    const addrJson = JSON.stringify(toPedidosCustomerAddressResponse(address));
    const journalJson = JSON.stringify(toPedidosPaymentJournalResponse(journal));

    for (const forbidden of ['"_id"', '"idempotencyKey"', '"idempotencyFingerprint"', '"normalizedPhone"', '"normalizedStreet"']) {
      assert.ok(!orderJson.includes(forbidden), `order response leaked ${forbidden}`);
      assert.ok(!addrJson.includes(forbidden), `address response leaked ${forbidden}`);
      assert.ok(!journalJson.includes(forbidden), `journal response leaked ${forbidden}`);
    }

    assert.equal(toPedidosOrderResponse(order).createdAt, now.toISOString());
    assert.equal(toPedidosOrderResponse(order).paymentClosing?.closedAt, now.toISOString());
    assert.equal(toPedidosPaymentJournalResponse(journal).createdAt, now.toISOString());

    const workspaceRes = toPedidosWorkspaceResponse({
      boardLayout: null,
      business: { id: 'biz-1', name: 'Cafe', currency: 'COP', timezone: 'America/Bogota' },
      actor: {
        id: 'op-1',
        name: 'Laura',
        email: 'laura@cafe.co',
        role: 'operator',
        stages: ['dispatch'],
        canCollectCash: true,
      },
      configVersion: 2,
      configReady: true,
      boardLayout: null,
      modalities: ['delivery', 'pickup'],
      onSiteMode: 'counter',
      fulfillment: {
        hasOwnCourier: true,
        carriers: [],
        pickupMode: 'eventual',
        confirmationMode: 'manual',
        whatsappNumber: '',
        riskThresholdActive: false,
        maxShippingCostRisk: 0,
        shippingPricingMode: 'fixed',
        flatShippingFee: 6000,
        freeShippingThreshold: 60000,
        minimumOrderActive: true,
        minimumOrderAmount: 20000,
      },
      payments: {
        methods: ['cash_on_delivery', 'bank_transfer'],
        requireTransferReceipt: true,
        requirePrepaymentBeforePrep: false,
        confirmationExpiryAction: 'alert_only',
        cancellationLimit: 'before_preparation',
      },
      sla: {
        confirmationMinutes: 5,
        preparationMinutes: 25,
        dispatchMinutes: 30,
        urgencyThresholdMinutes: 15,
        outOfHoursPolicy: 'reject',
        outOfHoursAutoReply: true,
        outOfHoursMessage: 'Cerrado',
      },
      policy: {
        version: 2,
        profile: 'food',
        modalities: ['delivery', 'pickup'],
        onSiteMode: 'counter',
        hasOwnCourier: true,
        carriers: [],
        shippingPricingMode: 'fixed',
        flatShippingFee: 6000,
        freeShippingThreshold: 60000,
        minimumOrderActive: true,
        minimumOrderAmount: 20000,
        paymentMethods: ['cash_on_delivery', 'bank_transfer'],
        allowedOrderPaymentMethods: ['cod', 'transfer'],
        requirePrepaymentBeforePrep: false,
        cancellationLimit: 'before_preparation',
        outOfHoursPolicy: 'reject',
        outOfHoursAutoReply: true,
        outOfHoursMessage: 'Cerrado',
        openNow: true,
        usingPublishedSnapshot: true,
      },
      orders: [order],
      addresses: [address],
      journal: [journal],
    });
    assert.equal(workspaceRes.actor.canCollectCash, true);
    assert.equal(workspaceRes.policy.usingPublishedSnapshot, true);
    assert.deepEqual(workspaceRes.policy.allowedOrderPaymentMethods, ['cod', 'transfer']);
  });
});
