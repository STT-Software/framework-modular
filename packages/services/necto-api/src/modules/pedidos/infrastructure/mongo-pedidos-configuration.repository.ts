import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type {
  CancellationStage,
  CarrierId,
  ConfirmationExpiryAction,
  ConfirmationMode,
  OnSiteMode,
  OperatorStage,
  OutOfHoursPolicy,
  PaymentMethodId,
  PedidosModality,
  PedidosProfileId,
  PedidosStep,
  PickupScheduleMode,
  ShippingPricingMode,
} from '../domain/catalog';
import type {
  FulfillmentSettings,
  PaymentPoliciesSettings,
  PedidosConfiguration,
  PedidosPublishedSnapshot,
  SlaSettings,
} from '../domain/configuration';
import { PedidosConfigurationRepository } from '../domain/pedidos-configuration.repository';
import {
  PedidosConfigurationRecord,
  type FulfillmentSettingsRecord,
  type PaymentPoliciesSettingsRecord,
  type PedidosPublishedSnapshotRecord,
  type SlaSettingsRecord,
} from './pedidos-configuration.schema';

type Lean = PedidosConfigurationRecord & { _id: unknown };

function isDuplicateKeyError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000;
}

function mapFulfillment(record: FulfillmentSettingsRecord): FulfillmentSettings {
  return {
    hasOwnCourier: record.hasOwnCourier,
    carriers: record.carriers.map((carrier) => ({
      id: carrier.id as CarrierId,
      name: carrier.name,
      enabled: carrier.enabled,
      isDefault: carrier.isDefault,
    })),
    pickupMode: record.pickupMode as PickupScheduleMode,
    confirmationMode: record.confirmationMode as ConfirmationMode,
    whatsappNumber: record.whatsappNumber ?? '',
    riskThresholdActive: record.riskThresholdActive,
    maxShippingCostRisk: record.maxShippingCostRisk,
    shippingPricingMode: record.shippingPricingMode as ShippingPricingMode,
    flatShippingFee: record.flatShippingFee,
    freeShippingThreshold: record.freeShippingThreshold,
    minimumOrderActive: record.minimumOrderActive,
    minimumOrderAmount: record.minimumOrderAmount,
  };
}

function mapPayments(record: PaymentPoliciesSettingsRecord): PaymentPoliciesSettings {
  return {
    methods: [...(record.methods as PaymentMethodId[])],
    requireTransferReceipt: record.requireTransferReceipt,
    requirePrepaymentBeforePrep: record.requirePrepaymentBeforePrep,
    confirmationExpiryAction: record.confirmationExpiryAction as ConfirmationExpiryAction,
    cancellationLimit: record.cancellationLimit as CancellationStage,
  };
}

function mapSla(record: SlaSettingsRecord): SlaSettings {
  return {
    confirmationMinutes: record.confirmationMinutes,
    preparationMinutes: record.preparationMinutes,
    dispatchMinutes: record.dispatchMinutes,
    urgencyThresholdMinutes: record.urgencyThresholdMinutes,
    outOfHoursPolicy: record.outOfHoursPolicy as OutOfHoursPolicy,
    outOfHoursAutoReply: record.outOfHoursAutoReply,
    outOfHoursMessage: record.outOfHoursMessage ?? '',
  };
}

function mapPublishedSnapshot(
  record: PedidosPublishedSnapshotRecord | null | undefined,
): PedidosPublishedSnapshot | null {
  if (!record) return null;
  return {
    version: record.version,
    profile: record.profile as PedidosProfileId,
    modalities: [...(record.modalities as PedidosModality[])],
    onSiteMode: record.onSiteMode as OnSiteMode,
    fulfillment: mapFulfillment(record.fulfillment),
    payments: mapPayments(record.payments),
    sla: mapSla(record.sla),
    publishedAt: record.publishedAt,
  };
}

function toDomain(record: Lean): PedidosConfiguration {
  return {
    businessId: record.businessId,
    profile: record.profile as PedidosProfileId,
    seeded: record.seeded,
    touched: record.touched,
    modalities: [...(record.modalities as PedidosModality[])],
    onSiteMode: record.onSiteMode as OnSiteMode,
    fulfillment: mapFulfillment(record.fulfillment),
    payments: mapPayments(record.payments),
    sla: mapSla(record.sla),
    operators: record.operators.map((operator) => ({
      id: operator.id,
      name: operator.name,
      email: operator.email,
      phone: operator.phone ?? null,
      stages: [...(operator.stages as OperatorStage[])],
      canCollectCash: Boolean(operator.canCollectCash),
      cashGrant: operator.cashGrant
        ? {
            grantedBy: operator.cashGrant.grantedBy,
            grantedAt: operator.cashGrant.grantedAt,
          }
        : null,
      cashRevokedAt: operator.cashRevokedAt ?? null,
      createdAt: operator.createdAt,
    })),
    currentStep: (record.currentStep as PedidosStep | null) ?? null,
    visitedSteps: [...(record.visitedSteps as PedidosStep[])],
    readyAt: record.readyAt ?? null,
    publishedSnapshot: mapPublishedSnapshot(record.publishedSnapshot),
    version: record.version,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

@Injectable()
export class MongoPedidosConfigurationRepository extends PedidosConfigurationRepository implements OnModuleInit {
  constructor(@InjectModel(PedidosConfigurationRecord.name) private readonly model: Model<PedidosConfigurationRecord>) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.model.init();
  }

  async findByBusinessId(businessId: string): Promise<PedidosConfiguration | null> {
    const record = await this.model.findOne({ businessId }).lean<Lean>();
    return record ? toDomain(record) : null;
  }

  async findByOperatorEmail(email: string): Promise<PedidosConfiguration[]> {
    const records = await this.model.find({ 'operators.email': email }).lean<Lean[]>();
    return records.map(toDomain);
  }

  async insert(config: PedidosConfiguration): Promise<PedidosConfiguration> {
    try {
      const record = await this.model.create({ ...config });
      return toDomain(record.toObject() as Lean);
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const existing = await this.findByBusinessId(config.businessId);
      if (!existing) throw error;
      return existing;
    }
  }

  async replace(expectedVersion: number, next: PedidosConfiguration): Promise<PedidosConfiguration | null> {
    const { businessId, createdAt: _createdAt, version: _version, ...content } = next;
    const record = await this.model
      .findOneAndUpdate(
        { businessId, version: expectedVersion },
        { $set: { ...content, version: expectedVersion + 1 } },
        { returnDocument: 'after' },
      )
      .lean<Lean>();
    return record ? toDomain(record) : null;
  }
}
