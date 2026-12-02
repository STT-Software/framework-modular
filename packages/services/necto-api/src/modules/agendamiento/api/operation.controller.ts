import { Body, Controller, Get, Param, ParseEnumPipe, ParseUUIDPipe, Patch, Post, Query, Req, UseInterceptors } from '@nestjs/common';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { BusinessAdminOnly, type AdminRequest } from '../../business-access/public';
import { AgendamientoOperationService } from '../application/operation.service';
import { AgendaQueryDto, AppointmentDto, AvailabilityDto, AvailabilityQueryDto, DateFilterDto, RescheduleDto, StatusDto } from './operation.dto';

const roles = { admin: 'admin', operator: 'operator' } as const;

@Controller('agendamiento/businesses/:businessId/operation/:role')
@BusinessAdminOnly()
@UseInterceptors(NoStoreInterceptor)
export class AgendamientoOperationController {
  constructor(private readonly operation: AgendamientoOperationService) {}

  private actor(request: AdminRequest, role: keyof typeof roles) {
    return { email: request.adminSession!.email, businessId: request.params.businessId, role };
  }

  @Get()
  workspace(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles) {
    return this.operation.workspace(this.actor(request, role));
  }

  @Get('home')
  home(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles) {
    return this.operation.home(this.actor(request, role));
  }

  @Get('analytics')
  insights(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Query() filter: DateFilterDto) {
    return this.operation.insights(this.actor(request, role), filter);
  }

  @Get('availability')
  availability(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles) {
    return this.operation.availability(this.actor(request, role));
  }

  @Patch('availability/:professionalId')
  updateAvailability(
    @Req() request: AdminRequest,
    @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles,
    @Param('professionalId', new ParseUUIDPipe({ version: '4' })) professionalId: string,
    @Body() body: AvailabilityDto,
  ) {
    const { revision, ...schedule } = body;
    return this.operation.updateAvailability(this.actor(request, role), professionalId, revision, schedule);
  }

  @Get('team')
  team(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles) {
    return this.operation.team(this.actor(request, role));
  }

  @Get('slots')
  slots(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Query() query: AvailabilityQueryDto) {
    return this.operation.slots(this.actor(request, role), query.professionalId, query.date, query.durationMinutes, query.appointmentId);
  }

  @Get('appointments')
  list(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Query() filter: AgendaQueryDto) {
    return this.operation.list(this.actor(request, role), filter.view, filter);
  }

  @Post('appointments')
  create(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Body() body: AppointmentDto) {
    const { requestId, ...appointment } = body;
    return this.operation.create(this.actor(request, role), requestId, appointment);
  }

  @Get('appointments/:id')
  detail(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.operation.detail(this.actor(request, role), id);
  }

  @Patch('appointments/:id/status')
  changeStatus(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() body: StatusDto) {
    return this.operation.changeStatus(this.actor(request, role), id, body.revision, body.status);
  }

  @Patch('appointments/:id/reschedule')
  reschedule(@Req() request: AdminRequest, @Param('role', new ParseEnumPipe(roles)) role: keyof typeof roles, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() body: RescheduleDto) {
    const { revision, ...slot } = body;
    return this.operation.reschedule(this.actor(request, role), id, revision, slot);
  }
}
