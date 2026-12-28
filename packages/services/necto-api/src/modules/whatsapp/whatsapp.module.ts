import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BusinessesModule } from '../businesses/public';
import { WhatsAppChannelService } from './application/whatsapp-channel.service';
import { WhatsAppChannel } from './domain/channel';
import {
  MongoWhatsAppConnectionRepository, WhatsAppConnectionRecord, WhatsAppConnectionSchema,
} from './infrastructure/mongo-whatsapp-connection.repository';
import { WhatsAppTokenCipher } from './infrastructure/whatsapp-token.cipher';

@Module({
  imports: [
    BusinessesModule,
    MongooseModule.forFeature([{ name: WhatsAppConnectionRecord.name, schema: WhatsAppConnectionSchema }]),
  ],
  providers: [
    WhatsAppTokenCipher,
    MongoWhatsAppConnectionRepository,
    { provide: WhatsAppChannel, useClass: WhatsAppChannelService },
  ],
  exports: [WhatsAppChannel],
})
export class WhatsAppModule {}
