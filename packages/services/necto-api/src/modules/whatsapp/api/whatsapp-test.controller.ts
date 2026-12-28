import { Body, Controller, Get, HttpCode, Param, Post, UseInterceptors } from '@nestjs/common';
import { Matches } from 'class-validator';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AdministersBusiness } from '../../business-access/public';
import { WhatsAppTestService } from '../application/whatsapp-test.service';

class TestReplyDto {
  @Matches(/^[a-f0-9]{64}$/)
  id: string;
}

@Controller('business-setup/businesses/:businessId/integrations/whatsapp/cloud-test')
@AdministersBusiness()
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppTestController {
  constructor(private readonly service: WhatsAppTestService) {}

  @Get()
  get(@Param('businessId') businessId: string) {
    return this.service.view(businessId);
  }

  @Post()
  @HttpCode(200)
  reply(@Param('businessId') businessId: string, @Body() input: TestReplyDto) {
    return this.service.reply(businessId, input.id);
  }
}
