import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req, UseInterceptors } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsString, Matches } from 'class-validator';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AdministersBusiness, type AdminRequest } from '../../business-access/public';
import { PENDING_DESTINATIONS, type PendingDestination, WhatsAppPendingService } from '../application/whatsapp-pending.service';

export class PendingMessageParams {
  @IsString()
  @IsNotEmpty()
  businessId: string;

  @Matches(/^[a-f0-9]{64}$/)
  id: string;
}

export class AssignPendingMessageDto {
  @IsIn(PENDING_DESTINATIONS)
  module: PendingDestination;
}

@Controller('business-setup/businesses/:businessId/integrations/whatsapp/pending')
@AdministersBusiness()
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppPendingController {
  constructor(@Inject(WhatsAppPendingService) private readonly pending: Pick<WhatsAppPendingService, 'list' | 'assign' | 'close'>) {}

  @Get()
  list(@Req() request: AdminRequest, @Param('businessId') businessId: string) {
    return this.pending.list(request.adminSession!.email, businessId);
  }

  @Post(':id/assign')
  @HttpCode(200)
  assign(@Req() request: AdminRequest, @Param() params: PendingMessageParams, @Body() input: AssignPendingMessageDto) {
    return this.pending.assign(request.adminSession!.email, params.businessId, params.id, input.module);
  }

  @Post(':id/close')
  @HttpCode(200)
  close(@Req() request: AdminRequest, @Param() params: PendingMessageParams) {
    return this.pending.close(request.adminSession!.email, params.businessId, params.id);
  }
}
