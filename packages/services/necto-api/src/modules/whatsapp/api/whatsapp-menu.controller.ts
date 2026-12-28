import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, UseInterceptors } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean } from 'class-validator';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { AdministersBusiness, type AdminRequest } from '../../business-access/public';
import { WhatsAppMenuService } from '../application/whatsapp-menu.service';

export class MenuSettingsDto {
  @IsBoolean()
  enabled: boolean;
}

export class MenuPreviewDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  messages: unknown[];
}

@Controller('business-setup/businesses/:businessId/integrations/whatsapp/menu')
@AdministersBusiness()
@UseInterceptors(NoStoreInterceptor)
export class WhatsAppMenuController {
  constructor(private readonly menus: WhatsAppMenuService) {}

  @Get()
  settings(@Req() request: AdminRequest, @Param('businessId') businessId: string) {
    return this.menus.settings(request.adminSession!.email, businessId);
  }

  @Put()
  configure(@Req() request: AdminRequest, @Param('businessId') businessId: string, @Body() input: MenuSettingsDto) {
    return this.menus.configure(request.adminSession!.email, businessId, input.enabled);
  }

  @Post('preview')
  @HttpCode(200)
  preview(@Req() request: AdminRequest, @Param('businessId') businessId: string, @Body() input: MenuPreviewDto) {
    return this.menus.preview(request.adminSession!.email, businessId, input.messages);
  }
}
