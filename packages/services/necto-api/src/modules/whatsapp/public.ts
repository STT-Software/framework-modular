/** Server-to-server contracts only. Connection records and access tokens stay inside this module. */
export { WhatsAppModule } from './whatsapp.module';
export {
  WhatsAppChannel, type WhatsAppContact, type WhatsAppPhone, type WhatsAppTurnNotice, type WhatsAppOrderNotice,
  type WhatsAppReply, type WhatsAppRequest, type WhatsAppRejection, type WhatsAppSendResult,
} from './domain/channel';
export { WhatsAppMessageReceived, WhatsAppDeliveryChanged, type WhatsAppRoute } from './domain/events';
