import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Clock } from '../../../platform/time/clock';
import { AdministeredBusinessProfiles, type AdministeredBusinessProfile } from '../../businesses/public';
import { SetupBusinessNotFoundError } from '../domain/errors';
import {
  applyWhatsAppAction, availableEvents, emptyWhatsAppDemo, WhatsAppDemoDisabled,
  type WhatsAppDemo, type WhatsAppDemoInput,
} from '../domain/whatsapp-demo';
import { WhatsAppDemoRepository } from '../domain/whatsapp-demo.repository';

@Injectable()
export class WhatsAppDemoService {
  private readonly demoAvailable: boolean;

  constructor(
    private readonly profiles: AdministeredBusinessProfiles,
    private readonly repository: WhatsAppDemoRepository,
    private readonly clock: Clock,
    config: ConfigService,
  ) {
    const flag = config.get<string>('NECTO_WHATSAPP_DEMO')?.trim();
    const environment = config.get<string>('NODE_ENV')?.trim() ?? '';
    this.demoAvailable = flag ? flag === 'true' : ['', 'development', 'test'].includes(environment);
  }

  async get(adminEmail: string, businessId: string) {
    const business = await this.requireBusiness(adminEmail, businessId);
    const stored = this.demoAvailable ? await this.repository.find(business.id) : null;
    return this.view(business, stored ?? emptyWhatsAppDemo());
  }

  async change(adminEmail: string, businessId: string, input: WhatsAppDemoInput) {
    const business = await this.requireBusiness(adminEmail, businessId);
    if (!this.demoAvailable) throw new WhatsAppDemoDisabled();
    const current = await this.repository.find(business.id) ?? emptyWhatsAppDemo();
    const next = applyWhatsAppAction(current, input, business.modules, this.clock.now());
    await this.repository.save(business.id, current.version, next);
    return this.view(business, next);
  }

  private async requireBusiness(adminEmail: string, businessId: string) {
    const business = await this.profiles.find(adminEmail, businessId);
    if (!business) throw new SetupBusinessNotFoundError();
    return business;
  }

  private view(business: AdministeredBusinessProfile, demo: WhatsAppDemo) {
    const events = availableEvents(business.modules).map(({ id, templateName, text }) => {
      const preference = demo.preferences.find(item => item.id === id);
      return { id, templateName, enabled: preference?.enabled ?? false, text: preference?.text ?? text };
    });
    return {
      businessId: business.id,
      businessName: business.name,
      mode: 'demo' as const,
      demoAvailable: this.demoAvailable,
      version: demo.version,
      status: demo.connected ? 'demo-connected' as const : 'disconnected' as const,
      line: demo.connected ? { displayName: business.name, phone: '+1 202 555 0147' } : null,
      lastCheckedAt: demo.lastCheckedAt?.toISOString() ?? null,
      events,
      history: demo.history
        .filter(entry => !entry.eventId || events.some(event => event.id === entry.eventId))
        .map(({ action, at, eventId }) => ({ action, at: at.toISOString(), ...(eventId && { eventId }) })),
    };
  }
}
