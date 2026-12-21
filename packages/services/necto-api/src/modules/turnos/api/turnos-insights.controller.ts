import { Body, Controller, Get, HttpCode, MessageEvent, Param, Post, Put, Query, Req, Res, Sse, StreamableFile, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { filter, map, type Observable } from 'rxjs';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { RequiresBusinessModule, type AdminRequest } from '../../business-access/public';
import type { TurnosScope } from '../application/turnos-access.service';
import { TurnosWorkdayService } from '../application/turnos-workday.service';
import { TurnosInsightsService } from '../application/turnos-insights.service';
import { TurnosSettingsService } from '../application/turnos-settings.service';
import { TurnosAutomaticService } from '../application/turnos-automatic.service';
import { TurnosStreamService } from '../application/turnos-stream.service';
import { TurnosSurveyService } from '../application/turnos-survey.service';
import { TurnosTicketService } from '../application/turnos-ticket.service';
import { TurnosTrackingService } from '../application/turnos-tracking.service';
import { TURNOS_MODULE_ID } from '../domain/catalog';
import { WorkdayActionDto, ActivityQueryDto, AutomaticDto, CancelTicketDto, CreateTicketDto, MoveTicketDto, RangeQueryDto, RoomScreenDto, StatisticsQueryDto, SurveyConfigDto, SurveyQueryDto, TicketListQueryDto } from './dto/operation.dto';
import {
  queueSummary,
  toActivityResponse,
  toOutcomeResponse,
  toAnalyticsResponse,
  toBoardResponse,
  toOverviewResponse,
  toRoomScreenResponse,
  toSurveyConfigResponse,
  toSurveyResponses,
  toTeamResponse,
  toTicketPage,
  toTicketResponse,
} from './turnos-operation.response';
import { Scope, UsesAdminScope } from './turnos-scope.guards';
import { toEventItem } from './turnos-stream.mapper';
const rangeOf = (query: RangeQueryDto) => ({ preset: query.range, from: query.from, to: query.to });
/**
 * What the ADMINISTRATOR of a business sees of Turnos running: the dashboard numbers, the team, the recent activity, every turn (with
 * search and filters), the CSV report, the room screen and the surveys. Guarded by `@RequiresBusinessModule('turnos')`: on every request
 * the person must be the current boss of that active business with Turnos enabled; an operator is never let in. Everything is real data
 * counted from the turns: an empty range answers zeros and `null`, never invented values. The administrator watches, configures and, like an
 * operator, can create, call and complete turns: what they do is attributed to them under their own identity (`admin:<email>`).
 */
@Controller('turnos/businesses/:businessId/insights')
@UsesAdminScope()
@RequiresBusinessModule(TURNOS_MODULE_ID)
@UseInterceptors(NoStoreInterceptor)
export class TurnosInsightsController {
  constructor(
    private readonly insights: TurnosInsightsService,
    private readonly tickets: TurnosTicketService,
    private readonly surveys: TurnosSurveyService,
    private readonly settings: TurnosSettingsService,
    private readonly stream: TurnosStreamService,
    private readonly automatic: TurnosAutomaticService,
    private readonly tracking: TurnosTrackingService,
    private readonly workdays: TurnosWorkdayService,
  ) {}
  @Get('workday/status')
  workdayStatus(@Scope() scope: TurnosScope) {
    return this.workdays.status(scope);
  }
  @Get('workday')
  workday(@Scope() scope: TurnosScope) {
    return this.workdays.preview(scope);
  }
  @Post('workday')
  @HttpCode(200)
  changeWorkday(@Scope() scope: TurnosScope, @Body() body: WorkdayActionDto) {
    return this.workdays.change(scope, body);
  }

  @Get('overview')
  async overview(@Scope() scope: TurnosScope, @Query() query: RangeQueryDto) {
    return toOverviewResponse(await this.insights.overview(scope, rangeOf(query)));
  }
  @Get('statistics')
  statistics(@Scope() scope: TurnosScope, @Query() query: StatisticsQueryDto) {
    return this.insights.statistics(scope, { ...rangeOf(query), queueId: query.queueId });
  }
  /** What each operator did in the range: turns attended, completed, absent, cancelled and average attention time. */
  @Get('team')
  async team(@Scope() scope: TurnosScope, @Query() query: RangeQueryDto) {
    return toTeamResponse(await this.insights.team(scope, rangeOf(query)));
  }
  @Get('activity')
  async activity(@Scope() scope: TurnosScope, @Query() query: ActivityQueryDto) {
    return { items: toActivityResponse(await this.insights.activity(scope, query.limit)) };
  }
  @Get('queues')
  async queues(@Scope() scope: TurnosScope) {
    return { queues: toBoardResponse(await this.tickets.board(scope)) };
  }
  /** Pauses a queue: no new turns, the existing ones stay. */
  @Post('queues/:queueId/pause')
  @HttpCode(200)
  async pause(@Scope() scope: TurnosScope, @Param('queueId') queueId: string) {
    return { queue: queueSummary(await this.tickets.setQueueStatus(scope, queueId, 'paused')) };
  }
  @Post('queues/:queueId/resume')
  @HttpCode(200)
  async resume(@Scope() scope: TurnosScope, @Param('queueId') queueId: string) {
    return { queue: queueSummary(await this.tickets.setQueueStatus(scope, queueId, 'active')) };
  }
  @Get('tickets')
  async list(@Scope() scope: TurnosScope, @Query() query: TicketListQueryDto) {
    return toTicketPage(await this.tickets.list(scope, { ...rangeOf(query), queueId: query.queueId, statuses: query.status, search: query.search, operatorId: query.operatorId, order: query.order, page: query.page, pageSize: query.pageSize }));
  }
  /** The report as a CSV file, with the same filters as the list (and today when no range is given). `X-Report-Truncated: true` when it was cut. */
  @Get('tickets.csv')
  async report(@Scope() scope: TurnosScope, @Query() query: TicketListQueryDto, @Res({ passthrough: true }) response: Response) {
    const report = await this.insights.report(scope, { ...rangeOf(query), queueId: query.queueId, statuses: query.status, search: query.search, operatorId: query.operatorId });
    response.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${report.fileName}"`,
      'X-Report-Rows': String(report.rows),
      'X-Report-Truncated': String(report.truncated),
    });
    // The BOM makes spreadsheets read the accents as UTF-8.
    return new StreamableFile(Buffer.from(`\uFEFF${report.csv}`, 'utf8'));
  }
  /** The administrator's current turn in this queue, or their latest active call. */
  @Get('tickets/current')
  async current(@Scope() scope: TurnosScope, @Query('queueId') queueId?: string) {
    const ticket = await this.tickets.current(scope, queueId);
    return { ticket: ticket ? toTicketResponse(ticket, { detail: true }) : null };
  }
  /** The administrator can also attend: creating, calling and completing turns are attributed to them, under their own identity. */
  @Post('queues/:queueId/tickets')
  async create(@Scope() scope: TurnosScope, @Param('queueId') queueId: string, @Body() dto: CreateTicketDto, @Res({ passthrough: true }) response: Response) {
    const { ticket, created } = await this.tickets.create(scope, queueId, dto);
    response.status(created ? 201 : 200);
    return { created, ticket: toTicketResponse(ticket) };
  }
  @Post('queues/:queueId/call-next')
  @HttpCode(200)
  async callNext(@Scope() scope: TurnosScope, @Param('queueId') queueId: string) {
    return toOutcomeResponse(await this.tickets.callNext(scope, queueId));
  }
  @Get('automatic')
  async automaticSessions(@Scope() scope: TurnosScope) {
    return this.automatic.list(scope);
  }
  @Post('queues/:queueId/automatic')
  @HttpCode(200)
  async automaticControl(@Scope() scope: TurnosScope, @Param('queueId') queueId: string, @Body() dto: AutomaticDto) {
    return this.automatic.control(scope, queueId, dto.action, dto.ticketId);
  }
  @Post('tickets/:ticketId/move')
  @HttpCode(200)
  async move(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string, @Body() dto: MoveTicketDto) {
    return this.tickets.move(scope, ticketId, dto.beforeTicketId);
  }
  @Post('tickets/:ticketId/call')
  @HttpCode(200)
  async call(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return toOutcomeResponse(await this.tickets.call(scope, ticketId));
  }
  @Post('tickets/:ticketId/complete')
  @HttpCode(200)
  async complete(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return toOutcomeResponse(await this.tickets.complete(scope, ticketId));
  }
  @Post('tickets/:ticketId/cancel')
  @HttpCode(200)
  async cancel(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string, @Body() dto: CancelTicketDto) {
    return toOutcomeResponse(await this.tickets.cancel(scope, ticketId, dto.reason ?? null));
  }
  @Post('tickets/:ticketId/no-show')
  @HttpCode(200)
  async noShow(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return toOutcomeResponse(await this.tickets.noShow(scope, ticketId));
  }
  @Get('tickets/:ticketId/tracking')
  viewTracking(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return this.tracking.view(scope, ticketId);
  }
  @Post('tickets/:ticketId/tracking/simulate')
  @HttpCode(200)
  simulateTracking(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return this.tracking.simulate(scope, ticketId);
  }
  @Post('tickets/:ticketId/tracking/link')
  @HttpCode(200)
  linkTracking(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return this.tracking.link(scope, ticketId);
  }
  @Get('tickets/:ticketId')
  async get(@Scope() scope: TurnosScope, @Param('ticketId') ticketId: string) {
    return { ticket: toTicketResponse(await this.tickets.get(scope, ticketId), { detail: true }) };
  }
  /** The settings of the room screen and the calls it would show now. */
  @Get('room-screen')
  async roomScreen(@Scope() scope: TurnosScope, @Query('view') view?: string, @Query('queueId') queueId?: string) {
    const mode = view === 'display' || view === 'preview' ? view : undefined;
    const screen = await this.insights.roomScreen(scope, scope.configuration.roomScreen, mode, queueId);
    return toRoomScreenResponse(screen);
  }
  @Put('room-screen')
  async saveRoomScreen(@Scope() scope: TurnosScope, @Body() dto: RoomScreenDto) {
    const saved = await this.settings.saveRoomScreen(scope, dto);
    return toRoomScreenResponse(await this.insights.roomScreen(scope, saved));
  }
  @Get('surveys/config')
  surveyConfig(@Scope() scope: TurnosScope) {
    return toSurveyConfigResponse(scope.configuration.survey);
  }
  @Put('surveys/config')
  async saveSurveyConfig(@Scope() scope: TurnosScope, @Body() dto: SurveyConfigDto) {
    return toSurveyConfigResponse(await this.settings.saveSurvey(scope, dto));
  }
  @Get('surveys/summary')
  async surveySummary(@Scope() scope: TurnosScope, @Query() query: SurveyQueryDto) {
    return toAnalyticsResponse(await this.surveys.analytics(scope, { ...rangeOf(query), queueId: query.queueId, operatorId: query.operatorId }));
  }
  @Get('surveys/responses')
  async surveyResponses(@Scope() scope: TurnosScope, @Query() query: SurveyQueryDto) {
    return toSurveyResponses(
      await this.surveys.responses(scope, { ...rangeOf(query), queueId: query.queueId, operatorId: query.operatorId, rating: query.rating, page: query.page, pageSize: query.pageSize }),
      true,
    );
  }
  /** Live updates of the whole business (Server-Sent Events); see the operator route for the events. */
  @Sse('events')
  events(@Scope() scope: TurnosScope, @Req() request: AdminRequest, @Query('view') view?: string, @Query('queueId') queueId?: string): Observable<MessageEvent> {
    const stream = this.stream.open({ role: 'admin', businessId: scope.businessId, email: scope.email, sessionId: request.adminSession!.id }, view !== 'display');
    // The display only needs invalidations. Never stream customer records into the room.
    if (view !== 'display') return stream.pipe(map(toEventItem));
    return stream.pipe(
      filter((item) => queueId === undefined || !item.event?.queueId || item.event.queueId === queueId),
      map((item) => ({ type: item.name, data: {} })),
    );
  }
}
