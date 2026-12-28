import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventsModule } from '../../platform/events/events.module';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessesModule } from '../businesses/public';
import { WhatsAppMenuController } from './api/whatsapp-menu.controller';
import { WhatsAppTestController } from './api/whatsapp-test.controller';
import { WhatsAppPendingController } from './api/whatsapp-pending.controller';
import { WhatsAppWebhookController } from './api/whatsapp-webhook.controller';
import { WhatsAppChannelService } from './application/whatsapp-channel.service';
import { WhatsAppInboxService } from './application/whatsapp-inbox.service';
import { WhatsAppMenuService } from './application/whatsapp-menu.service';
import { WhatsAppPendingService } from './application/whatsapp-pending.service';
import { WhatsAppRouter } from './application/whatsapp-router';
import { WhatsAppTestService } from './application/whatsapp-test.service';
import { WhatsAppWorker } from './application/whatsapp.worker';
import { WhatsAppChannel } from './domain/channel';
import { WhatsAppCloudApi } from './domain/cloud-api';
import { WhatsAppMenuStore } from './domain/conversation';
import { WhatsAppConnections, WhatsAppQueue } from './domain/queue';
import { WhatsAppOutbox } from './domain/request';
import { MetaCloudApi } from './infrastructure/meta-cloud-api';
import {
  MongoWhatsAppConnectionRepository, WhatsAppConnectionRecord, WhatsAppConnectionSchema,
} from './infrastructure/mongo-whatsapp-connection.repository';
import { WhatsAppTokenCipher } from './infrastructure/whatsapp-token.cipher';
import { CONVERSATIONS, ConversationSchema, MongoWhatsAppMenuStore } from './infrastructure/mongo-whatsapp-menu.store';
import { INBOX, InboxSchema, MongoWhatsAppQueue, OUTBOX, OutboxSchema } from './infrastructure/mongo-whatsapp-queue';

@Module({
  imports: [
    BusinessAccessModule, BusinessesModule, EventsModule, SecurityModule, TimeModule,
    MongooseModule.forFeature([
      { name: WhatsAppConnectionRecord.name, schema: WhatsAppConnectionSchema },
      { name: INBOX, schema: InboxSchema },
      { name: OUTBOX, schema: OutboxSchema },
      { name: CONVERSATIONS, schema: ConversationSchema },
    ]),
  ],
  controllers: [WhatsAppTestController, WhatsAppWebhookController, WhatsAppPendingController, WhatsAppMenuController],
  providers: [
    WhatsAppTokenCipher, WhatsAppInboxService, WhatsAppTestService, WhatsAppWorker, WhatsAppRouter, WhatsAppPendingService,
    WhatsAppMenuService,
    { provide: WhatsAppMenuStore, useClass: MongoWhatsAppMenuStore },
    { provide: WhatsAppConnections, useClass: MongoWhatsAppConnectionRepository },
    { provide: WhatsAppCloudApi, useClass: MetaCloudApi },
    { provide: WhatsAppQueue, useClass: MongoWhatsAppQueue },
    { provide: WhatsAppOutbox, useExisting: WhatsAppTestService },
    { provide: WhatsAppChannel, useClass: WhatsAppChannelService },
  ],
  exports: [WhatsAppChannel],
})
export class WhatsAppModule {}
