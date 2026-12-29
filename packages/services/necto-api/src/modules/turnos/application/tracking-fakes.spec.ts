import { ConfigService } from '@nestjs/config';
import type { WhatsAppChannel, WhatsAppNoticeHistory, WhatsAppNoticeSources } from '../../whatsapp/public';
import { BUSINESS_ID, LAURA, operationWorld } from '../fakes.spec';
import type { TrackingAttempt, TrackingKey, TrackingMessage, TrackingRepository } from '../domain/tracking';
import { SimulatedWhatsAppChannel } from './simulated-whatsapp.channel';
import { TurnosTrackingService } from './turnos-tracking.service';
import { TurnosWhatsAppChannel } from './turnos-whatsapp.channel';

export async function trackingWorld() {
  const w = await operationWorld();
  const messages = new Map<string, TrackingMessage>();
  const links = new Map<string, TrackingKey & { expiresAt: Date }>();
  const attempts = new Map<string, TrackingAttempt>();
  const store: TrackingRepository = {
    async recordAttempt({ ticketId }, attempt) { attempts.set(ticketId + '/' + attempt.kind, attempt); },
    async attempts({ ticketId }) {
      return [...attempts].filter(([key]) => key.startsWith(ticketId + '/')).map(([, value]) => value);
    },
    async record({ ticketId }, key, message) {
      const id = ticketId + '/' + key;
      if (messages.has(id)) return false;
      messages.set(id, message);
      return true;
    },
    async history({ ticketId }) {
      return [...messages].filter(([key]) => key.startsWith(ticketId + '/')).map(([, value]) => value);
    },
    async saveLink(key, hash, expiresAt) { links.set(hash, { ...key, expiresAt }); },
    async resolveLink(hash, now) {
      const record = links.get(hash);
      return record && now < record.expiresAt ? record : null;
    },
  };
  const channel = new SimulatedWhatsAppChannel(store);
  const tracking = new TurnosTrackingService(w.ticketService, w.tickets, w.store, w.directory, store, channel, w.hub, w.clock);
  const scope = await w.operator(LAURA);
  return { ...w, tracking, scope, links, messages, channel, attempts, repository: store };
}

export function connectTracking(
  w: Awaited<ReturnType<typeof trackingWorld>>, channel: WhatsAppChannel,
  sources: WhatsAppNoticeSources, history: WhatsAppNoticeHistory, disabled = false,
) {
  const config = new ConfigService({
    NODE_ENV: 'test', WHATSAPP_TEST_BUSINESS_ID: BUSINESS_ID,
    WHATSAPP_TEST_TRACKING_ORIGIN: 'https://tracking.example.test/',
    WHATSAPP_TEST_TURNOS_UNTIL: disabled ? '' : new Date(w.clock.now().getTime() + 3600000).toISOString(),
  });
  const live = new TurnosWhatsAppChannel(config, w.clock, w.tickets, w.repository, w.channel, channel, sources, history);
  const tracking = new TurnosTrackingService(w.ticketService, w.tickets, w.store, w.directory, w.repository, live, w.hub, w.clock);
  live.onModuleInit();
  tracking.onModuleInit();
  const drain = async () => { await tracking.onApplicationShutdown(); tracking.onModuleInit(); };
  return { ...w, tracking, live, drain };
}
