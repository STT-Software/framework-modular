import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException, Controller, ForbiddenException, Get, HttpCode, Inject, Post, Query, Req, Res,
  ServiceUnavailableException, UnsupportedMediaTypeException, UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { DomainError } from '../../../platform/errors/domain-error';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { WhatsAppInboxService } from '../application/whatsapp-inbox.service';

function tokenDigest(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

@Controller('webhooks/whatsapp')
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppWebhookController {
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(WhatsAppInboxService) private readonly inbox: WhatsAppInboxService,
  ) {}

  @Get()
  verify(@Query() query: Record<string, unknown>, @Res({ passthrough: true }) response: Response): string {
    const verifyToken = this.config.get<string>('WHATSAPP_VERIFY_TOKEN');
    if (!verifyToken?.trim()) throw new ServiceUnavailableException();
    const token = query['hub.verify_token'];
    const challenge = query['hub.challenge'];
    if (query['hub.mode'] !== 'subscribe' || typeof token !== 'string'
      || !timingSafeEqual(tokenDigest(token), tokenDigest(verifyToken))) {
      throw new ForbiddenException();
    }
    if (typeof challenge !== 'string' || !challenge.trim()) throw new BadRequestException();
    response.type('text/plain');
    return challenge;
  }

  @Post()
  @HttpCode(200)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  async receive(@Req() request: Request): Promise<void> {
    const appSecret = this.config.get<string>('WHATSAPP_APP_SECRET');
    if (!appSecret?.trim()) throw new ServiceUnavailableException();
    if (!request.is('application/json')) throw new UnsupportedMediaTypeException();
    const body = request.body;
    const signature = request.get('x-hub-signature-256');
    if (!Buffer.isBuffer(body) || !signature || !/^sha256=[a-fA-F0-9]{64}$/.test(signature)) {
      throw new ForbiddenException();
    }
    const expected = createHmac('sha256', appSecret).update(body).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))) throw new ForbiddenException();

    let payload: unknown;
    try {
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    } catch {
      throw new BadRequestException();
    }
    try {
      await this.inbox.receive(payload);
    } catch (error) {
      if (error instanceof DomainError && error.kind === 'invalid') throw new BadRequestException();
      throw new ServiceUnavailableException();
    }
  }

}
