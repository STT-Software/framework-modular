import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventsModule } from '../../platform/events/events.module';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessesModule } from '../businesses/public';
import { WhatsAppMenuController } from './api/whatsapp-menu.controller';
import { WhatsAppPermissionController } from './api/whatsapp-permission.controller';
import { WhatsAppTestController } from './api/whatsapp-test.controller';
import { WhatsAppPendingController } from './api/whatsapp-pending.controller';
import { WhatsAppWebhookController } from './api/whatsapp-webhook.controller';
import { WhatsAppChannelService } from './application/whatsapp-channel.service';
import { WhatsAppInboxService } from './application/whatsapp-inbox.service';
import { WhatsAppMenuService } from './application/whatsapp-menu.service';
import { WhatsAppPendingService } from './application/whatsapp-pending.service';
import { WhatsAppPolicyService } from './application/whatsapp-policy.service';
import { WhatsAppNoticeService } from './application/whatsapp-notice.service';
import { WhatsAppRouter } from './application/whatsapp-router';
import { WhatsAppTestService } from './application/whatsapp-test.service';
import { WhatsAppWorker } from './application/whatsapp.worker';
import { WhatsAppChannel } from './domain/channel';
import { WhatsAppConsent } from './domain/consent';
import { WhatsAppNoticeHistory } from './domain/notice-history';
import { WhatsAppNoticeSources } from './domain/notice-sources';
import { WhatsAppTemplateDirectory } from './domain/approved-template';
import { WhatsAppPermissionStore } from './domain/permission-store';
import { WhatsAppCloudApi } from './domain/cloud-api';
import { WhatsAppMenuStore } from './domain/conversation';
import { WhatsAppConnections, WhatsAppQueue } from './domain/queue';
import { WhatsAppOutbox } from './domain/request';
import { MetaCloudApi } from './infrastructure/meta-cloud-api';
import { MetaApprovedTemplateDirectory } from './infrastructure/meta-approved-template';
import {
  MongoWhatsAppPermissionStore, PERMISSIONS, PERMISSION_EVENTS, PermissionSchema, PermissionEventSchema,
} from './infrastructure/mongo-whatsapp-permission.store';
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
      { name: PERMISSIONS, schema: PermissionSchema },
      { name: PERMISSION_EVENTS, schema: PermissionEventSchema },
    ]),
  ],
  controllers: [WhatsAppTestController, WhatsAppWebhookController, WhatsAppPendingController, WhatsAppMenuController,
    WhatsAppPermissionController],
  providers: [
    WhatsAppTokenCipher, WhatsAppInboxService, WhatsAppTestService, WhatsAppWorker, WhatsAppRouter, WhatsAppPendingService,
    WhatsAppMenuService, WhatsAppPolicyService, WhatsAppNoticeService, WhatsAppNoticeSources,
    { provide: WhatsAppConsent, useExisting: WhatsAppPolicyService },
    { provide: WhatsAppPermissionStore, useClass: MongoWhatsAppPermissionStore },
    { provide: WhatsAppTemplateDirectory, useClass: MetaApprovedTemplateDirectory },
    { provide: WhatsAppMenuStore, useClass: MongoWhatsAppMenuStore },
    { provide: WhatsAppConnections, useClass: MongoWhatsAppConnectionRepository },
    { provide: WhatsAppCloudApi, useClass: MetaCloudApi },
    { provide: WhatsAppQueue, useClass: MongoWhatsAppQueue },
    { provide: WhatsAppNoticeHistory, useExisting: WhatsAppQueue },
    { provide: WhatsAppOutbox, useExisting: WhatsAppTestService },
    { provide: WhatsAppChannel, useClass: WhatsAppChannelService },
  ],
  exports: [WhatsAppChannel, WhatsAppConsent, WhatsAppNoticeSources, WhatsAppNoticeHistory],
})
export class WhatsAppModule {}
