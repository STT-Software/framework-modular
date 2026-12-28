import { Body, Controller, Get, HttpCode, Param, Post, Req, UseInterceptors } from '@nestjs/common';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AdministersBusiness, type AdminRequest } from '../../business-access/public';
import { WhatsAppDemoService } from '../application/whatsapp-demo.service';
import { WhatsAppDemoDto } from './dto/whatsapp-demo.dto';

@Controller('business-setup/businesses/:businessId/integrations/whatsapp')
@AdministersBusiness()
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppDemoController {
  constructor(private readonly demo: WhatsAppDemoService) {}

  @Get()
  get(@Req() request: AdminRequest, @Param('businessId') businessId: string) {
    return this.demo.get(request.adminSession!.email, businessId);
  }

  @Post()
  @HttpCode(200)
  change(@Req() request: AdminRequest, @Param('businessId') businessId: string, @Body() dto: WhatsAppDemoDto) {
    return this.demo.change(request.adminSession!.email, businessId, dto);
  }
}
