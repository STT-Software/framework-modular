import { Body, Controller, HttpCode, Param, Post, Req, UseInterceptors } from '@nestjs/common';
import { IsIn, IsString, Matches } from 'class-validator';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AdministersBusiness, type AdminRequest } from '../../business-access/public';
import { WhatsAppPolicyService } from '../application/whatsapp-policy.service';
import type { Purpose } from '../domain/permission-store';

export class ContactLookupDto {
  @IsString()
  @Matches(/^\+[1-9]\d{6,14}$/)
  phone: string;
}

export class ContactRevocationDto extends ContactLookupDto {
  @IsIn(['turnos', 'pedidos', 'all'])
  purpose: Purpose | 'all';
}

@Controller('business-setup/businesses/:businessId/integrations/whatsapp/permissions')
@AdministersBusiness()
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppPermissionController {
  constructor(private readonly policy: WhatsAppPolicyService) {}

  @Post('lookup')
  @HttpCode(200)
  lookup(@Req() request: AdminRequest, @Param('businessId') id: string, @Body() input: ContactLookupDto) {
    return this.policy.lookup(request.adminSession!.email, id, input.phone);
  }

  @Post('revoke')
  @HttpCode(200)
  revoke(@Req() request: AdminRequest, @Param('businessId') id: string, @Body() input: ContactRevocationDto) {
    return this.policy.revoke(request.adminSession!.email, id, input.phone, input.purpose);
  }
}
