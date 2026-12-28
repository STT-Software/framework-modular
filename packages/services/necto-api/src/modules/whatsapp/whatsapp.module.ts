import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EventsModule } from '../../platform/events/events.module';
import { SecurityModule } from '../../platform/security/security.module';
import { TimeModule } from '../../platform/time/time.module';
import { BusinessAccessModule } from '../business-access/public';
import { BusinessesModule } from '../businesses/public';
import { WhatsAppTestController } from './api/whatsapp-test.controller';
import { WhatsAppWebhookController } from './api/whatsapp-webhook.controller';
import { WhatsAppChannelService } from './application/whatsapp-channel.service';
import { WhatsAppInboxService } from './application/whatsapp-inbox.service';
import { WhatsAppTestService } from './application/whatsapp-test.service';
import { WhatsAppWorker } from './application/whatsapp.worker';
import { WhatsAppChannel } from './domain/channel';
import { WhatsAppCloudApi } from './domain/cloud-api';
import { WhatsAppConnections, WhatsAppQueue } from './domain/queue';
import { WhatsAppOutbox } from './domain/request';
import { MetaCloudApi } from './infrastructure/meta-cloud-api';
import {
  MongoWhatsAppConnectionRepository, WhatsAppConnectionRecord, WhatsAppConnectionSchema,
} from './infrastructure/mongo-whatsapp-connection.repository';
import { WhatsAppTokenCipher } from './infrastructure/whatsapp-token.cipher';
import { INBOX, InboxSchema, MongoWhatsAppQueue, OUTBOX, OutboxSchema } from './infrastructure/mongo-whatsapp-queue';

@Module({
  imports: [
    BusinessAccessModule, BusinessesModule, EventsModule, SecurityModule, TimeModule,
    MongooseModule.forFeature([
      { name: WhatsAppConnectionRecord.name, schema: WhatsAppConnectionSchema },
      { name: INBOX, schema: InboxSchema },
      { name: OUTBOX, schema: OutboxSchema },
    ]),
  ],
  controllers: [WhatsAppTestController, WhatsAppWebhookController],
  providers: [
    WhatsAppTokenCipher, WhatsAppInboxService, WhatsAppTestService, WhatsAppWorker,
    { provide: WhatsAppConnections, useClass: MongoWhatsAppConnectionRepository },
    { provide: WhatsAppCloudApi, useClass: MetaCloudApi },
    { provide: WhatsAppQueue, useClass: MongoWhatsAppQueue },
    { provide: WhatsAppOutbox, useExisting: WhatsAppTestService },
    { provide: WhatsAppChannel, useClass: WhatsAppChannelService },
  ],
  exports: [WhatsAppChannel],
})
export class WhatsAppModule {}
