import { Body, Controller, Get, Headers, Param, ParseEnumPipe, Patch, Post, Put, Req, UseInterceptors } from '@nestjs/common';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { BusinessAdminOnly, type AdminRequest } from '../../business-access/public';
import { PedidosPickupsService } from '../application/pedidos-pickups.service';
import { CreatePickupDto, SavePickupScheduleDto, SetPickupActiveDto, UpdatePickupStatusDto } from './dto/pedidos-pickups.dto';

const ROLES = { admin: 'admin', operator: 'operator' } as const;
type OperationRole = keyof typeof ROLES;

@Controller('pedidos/businesses/:businessId/operation/:role/pickups')
@BusinessAdminOnly()
@UseInterceptors(NoStoreInterceptor)
export class PedidosPickupsController {
  constructor(private readonly service: PedidosPickupsService) {}

  private caller(request: AdminRequest, businessId: string, role: OperationRole) {
    return { email: request.adminSession!.email, businessId, role };
  }

  @Get()
  list(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
  ) {
    return this.service.list(this.caller(request, businessId, role));
  }

  @Post()
  create(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Body() body: CreatePickupDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.service.create(this.caller(request, businessId, role), body, key);
  }

  @Patch(':pickupId/status')
  updateStatus(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('pickupId') id: string,
    @Body() body: UpdatePickupStatusDto,
  ) {
    return this.service.updateStatus(this.caller(request, businessId, role), id, body.status, body.note);
  }

  @Post('schedules')
  createSchedule(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Body() body: SavePickupScheduleDto,
  ) {
    return this.service.saveSchedule(this.caller(request, businessId, role), body);
  }

  @Put('schedules/:scheduleId')
  editSchedule(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('scheduleId') id: string,
    @Body() body: SavePickupScheduleDto,
  ) {
    return this.service.saveSchedule(this.caller(request, businessId, role), body, id);
  }

  @Patch('schedules/:scheduleId/active')
  setActive(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('scheduleId') id: string,
    @Body() body: SetPickupActiveDto,
  ) {
    return this.service.setActive(this.caller(request, businessId, role), id, body.enabled);
  }
}
