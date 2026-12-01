import { Body, Controller, Get, HttpCode, Param, Post, Put, Req, UseInterceptors } from '@nestjs/common';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { RequiresBusinessModule, type AdminRequest } from '../../business-access/public';
import { AgendamientoConfigurationService } from '../application/configuration.service';
import { AGENDAMIENTO_MODULE_ID } from '../domain/configuration';
import { ConfigurationDto } from './configuration.dto';

@Controller('agendamiento/businesses/:businessId')
@RequiresBusinessModule(AGENDAMIENTO_MODULE_ID)
@UseInterceptors(NoStoreInterceptor)
export class AgendamientoController {
  constructor(private readonly service: AgendamientoConfigurationService) {}

  @Get()
  get(@Req() request: AdminRequest, @Param('businessId') businessId: string) {
    return this.service.get(request.adminSession!.email, businessId);
  }

  @Put()
  save(@Req() request: AdminRequest, @Param('businessId') businessId: string, @Body() dto: ConfigurationDto) {
    return this.service.save(request.adminSession!.email, businessId, dto);
  }

  @Post('complete')
  @HttpCode(200)
  complete(@Req() request: AdminRequest, @Param('businessId') businessId: string, @Body() dto: ConfigurationDto) {
    return this.service.save(request.adminSession!.email, businessId, dto, true);
  }
}
