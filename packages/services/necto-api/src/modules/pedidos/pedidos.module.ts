import { PipelineAutomationWorker } from './application/pipeline-automation.worker';
import { ScheduledOrdersWorker } from './application/scheduled-orders.worker';
import { AgendamientoModule, AGENDAMIENTO_MODULE_ID } from '../agendamiento/public';
import { PipelineAppointmentsService } from './application/pipeline-appointments.service';
import { PipelineAppointmentsRepository } from './domain/pipeline-appointments';
import { LINK_MODEL, LinkSchema, MongoPipelineAppointmentsRepository } from './infrastructure/mongo-pipeline-appointments.repository';
import { PedidosConversationsController, PipelineAppointmentsController } from './api/pedidos-conversations.controller';
import { PedidosConversationsService } from './application/pedidos-conversations.service';
import { PedidosConversationRepository } from './domain/pedidos-conversation.repository';
import { MongoPedidosConversationRepository } from './infrastructure/mongo-pedidos-conversation.repository';
import {
  CONFIG_MODEL, CONVERSATION_MODEL, ConversationConfigSchema, ConversationSchema,
} from './infrastructure/pedidos-conversation.schema';
import { PedidosCatalogController, StorefrontController } from './api/storefront.controller';
import { StorefrontService } from './application/storefront.service';
import { CatalogService } from './application/catalog.service';
import { CatalogAdminRepository, PedidosCatalogRepository } from './domain/storefront';
import { MongoPedidosCatalogRepository, PedidosCatalogFileRecord, PedidosCatalogFileSchema, PedidosCatalogRecord, PedidosCatalogSchema } from './infrastructure/mongo-pedidos-catalog.repository';
import { PedidosTransactions } from './domain/pedidos-transactions';
import { MongoPedidosTransactions } from './infrastructure/mongo-pedidos-transactions';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessSetupModule } from '../business-setup/public';
import { BusinessesModule, isBusinessModuleAvailable } from '../businesses/public';
import { PedidosOperationController } from './api/pedidos-operation.controller';
import { PedidosOperatorController } from './api/pedidos-operator.controller';
import { PedidosPickupsController } from './api/pedidos-pickups.controller';
import { PedidosPickupsService } from './application/pedidos-pickups.service';
import { PedidosPickupRepository } from './domain/pedidos-pickup.repository';
import { MongoPedidosPickupRepository } from './infrastructure/mongo-pedidos-pickup.repository';
import { PICKUP_MODEL, SCHEDULE_MODEL, PickupSchema, PickupScheduleSchema } from './infrastructure/pedidos-pickup.schema';
import { PedidosController } from './api/pedidos.controller';
import { PedidosConfigurationService } from './application/pedidos-configuration.service';
import { PedidosConfigurationStore } from './application/pedidos-configuration.store';
import { PedidosBoardLayoutRepository } from './domain/board-layout';
import { BOARD_LAYOUT_MODEL, BoardLayoutSchema, MongoPedidosBoardLayoutRepository } from './infrastructure/mongo-pedidos-board-layout.repository';
import { PedidosOperationService } from './application/pedidos-operation.service';
import { PedidosOperatorAccessSource } from './application/pedidos-operator-access.source';
import { PedidosOperatorService } from './application/pedidos-operator.service';
import { PedidosSetupStatusSource } from './application/pedidos-setup-status.source';
import { PedidosWrites } from './application/pedidos-writes';
import { PedidosAddressRepository } from './domain/pedidos-address.repository';
import { PedidosConfigurationRepository } from './domain/pedidos-configuration.repository';
import { PedidosOrderRepository } from './domain/pedidos-order.repository';
import { PedidosPaymentJournalRepository } from './domain/pedidos-payment-journal.repository';
import { MongoPedidosAddressRepository } from './infrastructure/mongo-pedidos-address.repository';
import { MongoPedidosConfigurationRepository } from './infrastructure/mongo-pedidos-configuration.repository';
import { MongoPedidosOrderRepository } from './infrastructure/mongo-pedidos-order.repository';
import { MongoPedidosPaymentJournalRepository } from './infrastructure/mongo-pedidos-payment-journal.repository';
import { PedidosAddressRecord, PedidosAddressSchema } from './infrastructure/pedidos-address.schema';
import { PedidosConfigurationRecord, PedidosConfigurationSchema } from './infrastructure/pedidos-configuration.schema';
import {
  PedidosOrderCounterRecord,
  PedidosOrderCounterSchema,
  PedidosOrderRecord,
  PedidosOrderSchema,
} from './infrastructure/pedidos-order.schema';
import { PedidosPaymentJournalRecord, PedidosPaymentJournalSchema } from './infrastructure/pedidos-payment-journal.schema';

// Register the integration only when the target module is available, including its HTTP routes.
const withAppointments = isBusinessModuleAvailable(AGENDAMIENTO_MODULE_ID);

/**
 * Pedidos capability module (configuration, operator workspace view, and operational order persistence).
 * Owns `pedidos_configurations`, `pedidos_orders`, `pedidos_order_counters`, `pedidos_customer_addresses`,
 * `pedidos_payment_journal`, `pedidos_pickups`, `pedidos_pickup_schedules`, `pedidos_conversations`, `pedidos_appointment_links`, and `pedidos_conversation_configs`.
 */
@Module({
  imports: [
    ...(withAppointments ? [AgendamientoModule] : []),
    SecurityModule,
    TimeModule,
    BusinessesModule,
    BusinessAccessModule,
    BusinessSetupModule,
    MongooseModule.forFeature([
      ...(withAppointments ? [{ name: LINK_MODEL, schema: LinkSchema }] : []),
      { name: CONVERSATION_MODEL, schema: ConversationSchema },
      { name: CONFIG_MODEL, schema: ConversationConfigSchema },
      { name: PedidosCatalogFileRecord.name, schema: PedidosCatalogFileSchema },
      { name: PedidosCatalogRecord.name, schema: PedidosCatalogSchema },
      { name: PedidosConfigurationRecord.name, schema: PedidosConfigurationSchema },
      { name: BOARD_LAYOUT_MODEL, schema: BoardLayoutSchema },
      { name: PICKUP_MODEL, schema: PickupSchema },
      { name: SCHEDULE_MODEL, schema: PickupScheduleSchema },
      { name: PedidosOrderRecord.name, schema: PedidosOrderSchema },
      { name: PedidosOrderCounterRecord.name, schema: PedidosOrderCounterSchema },
      { name: PedidosAddressRecord.name, schema: PedidosAddressSchema },
      { name: PedidosPaymentJournalRecord.name, schema: PedidosPaymentJournalSchema },
    ]),
  ],
  controllers: [
    ...(withAppointments ? [PipelineAppointmentsController] : []),
    PedidosConversationsController, PedidosCatalogController, StorefrontController, PedidosController,
    PedidosOperatorController, PedidosOperationController, PedidosPickupsController,
  ],
  providers: [
    PipelineAutomationWorker,
    ScheduledOrdersWorker,
    ...(withAppointments ? [
      PipelineAppointmentsService,
      { provide: PipelineAppointmentsRepository, useClass: MongoPipelineAppointmentsRepository },
    ] : []),
    PedidosConversationsService,
    { provide: PedidosConversationRepository, useClass: MongoPedidosConversationRepository },
    StorefrontService,
    CatalogService,
    { provide: CatalogAdminRepository, useClass: MongoPedidosCatalogRepository },
    { provide: PedidosCatalogRepository, useExisting: CatalogAdminRepository },
    { provide: PedidosTransactions, useClass: MongoPedidosTransactions },
    { provide: PedidosPickupRepository, useClass: MongoPedidosPickupRepository },
    PedidosPickupsService,
    { provide: PedidosConfigurationRepository, useClass: MongoPedidosConfigurationRepository },
    { provide: PedidosOrderRepository, useClass: MongoPedidosOrderRepository },
    { provide: PedidosAddressRepository, useClass: MongoPedidosAddressRepository },
    { provide: PedidosPaymentJournalRepository, useClass: MongoPedidosPaymentJournalRepository },
    PedidosConfigurationStore,
    PedidosConfigurationService,
    PedidosOperatorService,
    PedidosWrites,
    { provide: PedidosBoardLayoutRepository, useClass: MongoPedidosBoardLayoutRepository },
    PedidosOperationService,
    PedidosOperatorAccessSource,
    PedidosSetupStatusSource,
  ],
})
export class PedidosModule {}
