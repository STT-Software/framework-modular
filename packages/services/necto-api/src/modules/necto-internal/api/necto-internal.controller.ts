import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Req, UseGuards, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { SupportAccountEmailService } from '../application/support-account-email.service';
import { ConfirmAccountEmailDto, RequestAccountEmailDto } from './account-email-change.dto';
import { ClientDashboardService } from '../application/client-dashboard.service';
import { SupportBusinessActionsService } from '../application/support-business-actions.service';
import { SupportCasesService } from '../application/support-cases.service';
import { NectoStaffGuard, type NectoStaffRequest } from './necto-staff.guard';
import { SupportBusinessActionDto, SupportBusinessActionParams, toActionRequest } from './support-business-action.dto';
import { OpenSupportCaseDto, SupportCaseParams, SupportNoteDto } from './support-case.dto';

@Controller('necto-internal')
@UseGuards(NectoStaffGuard)
export class NectoInternalController {
  constructor(
    private readonly emails: SupportAccountEmailService,
    private readonly dashboard: ClientDashboardService,
    private readonly cases: SupportCasesService,
    private readonly businessActions: SupportBusinessActionsService,
  ) {}

  @Get('dashboard')
  @Header('Cache-Control', 'private, no-store')
  readDashboard(@Req() request: NectoStaffRequest) {
    return this.dashboard.read(request.nectoStaff);
  }

  @Post('cases')
  openCase(@Req() request: NectoStaffRequest, @Body() body: OpenSupportCaseDto) {
    return this.cases.open(request.nectoStaff, body);
  }

  @Post('cases/:id/notes')
  @HttpCode(HttpStatus.OK)
  addNote(@Req() request: NectoStaffRequest, @Param() params: SupportCaseParams, @Body() body: SupportNoteDto) {
    return this.cases.addNote(request.nectoStaff, params.id, body.note);
  }

  @Post('cases/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Req() request: NectoStaffRequest, @Param() params: SupportCaseParams) {
    return this.cases.resolve(request.nectoStaff, params.id);
  }

  @Post('cases/:id/account-email-change/request')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(NoStoreInterceptor)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestEmail(@Req() request: NectoStaffRequest, @Param() params: SupportCaseParams, @Body() body: RequestAccountEmailDto) {
    return this.emails.request(request.nectoStaff, params.id, body);
  }

  @Post('cases/:id/account-email-change/confirm')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(NoStoreInterceptor)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  confirmEmail(@Req() request: NectoStaffRequest, @Param() params: SupportCaseParams, @Body() body: ConfirmAccountEmailDto) {
    return this.emails.confirm(request.nectoStaff, params.id, body);
  }

  @Get('cases/:id/businesses')
  @Header('Cache-Control', 'private, no-store')
  listCaseBusinesses(@Param() params: SupportCaseParams) {
    return this.businessActions.listBusinesses(params.id);
  }

  @Post('cases/:id/business-actions')
  @HttpCode(HttpStatus.OK)
  executeBusinessAction(@Req() request: NectoStaffRequest, @Param() params: SupportCaseParams, @Body() body: SupportBusinessActionDto) {
    return this.businessActions.execute(request.nectoStaff, params.id, toActionRequest(body));
  }

  @Post('cases/:id/business-actions/:operationId/retry')
  @HttpCode(HttpStatus.OK)
  retryBusinessAction(@Param() params: SupportBusinessActionParams) {
    return this.businessActions.retry(params.id, params.operationId);
  }
}
