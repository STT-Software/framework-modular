import { Body, Controller, Get, Param, ParseEnumPipe, Patch, Post, Put, Req, UseInterceptors } from '@nestjs/common';
import { PipelineAppointmentsService } from '../application/pipeline-appointments.service';
import { AppointmentLinkDto, AssistanceSettingsDto, PipelineDto } from './dto/pipeline.dto';
import { OpportunityDto } from './dto/opportunity.dto';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { BusinessAdminOnly, type AdminRequest } from '../../business-access/public';
import { PedidosConversationsService } from '../application/pedidos-conversations.service';
import {
  AgentMessageDto, ChannelConfigDto, ConversationActionDto, InboundDto, OrderEventDto, OrderReceiptDto,
} from './dto/pedidos-conversations.dto';

const ROLES = { admin: 'admin', operator: 'operator' } as const;

const CONVERSATIONS_PATH = 'pedidos/businesses/:businessId/operation/:role/conversations';

@Controller(CONVERSATIONS_PATH)
@BusinessAdminOnly()
@UseInterceptors(NoStoreInterceptor)
export class PedidosConversationsController {
  constructor(private readonly service: PedidosConversationsService) {}

  @Get()
  list(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
  ) {
    return this.service.list({ email: request.adminSession!.email, businessId, role });
  }

  @Put('pipeline/assistance')
  setAssistance(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: AssistanceSettingsDto,
  ) {
    return this.service.setAssistance({ email: request.adminSession!.email, businessId, role }, body);
  }

  @Put('pipeline')
  publishLayout(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: PipelineDto,
  ) {
    return this.service.publishLayout({ email: request.adminSession!.email, businessId, role }, body);
  }

  @Post('inbound')
  inbound(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: InboundDto,
  ) {
    return this.service.inbound({ email: request.adminSession!.email, businessId, role }, body);
  }

  @Post(':conversationId/messages')
  message(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Param('conversationId') id: string,
    @Body() body: AgentMessageDto,
  ) {
    return this.service.message({ email: request.adminSession!.email, businessId, role }, id, body);
  }

  @Post('order-receipt')
  receipt(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: OrderReceiptDto,
  ) {
    return this.service.receipt({ email: request.adminSession!.email, businessId, role }, body);
  }

  @Post('order-event')
  orderEvent(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: OrderEventDto,
  ) {
    return this.service.orderEvent({ email: request.adminSession!.email, businessId, role }, body);
  }

  @Post(':conversationId/opportunities/actions')
  opportunity(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Param('conversationId') id: string,
    @Body() body: OpportunityDto,
  ) {
    return this.service.opportunity({ email: request.adminSession!.email, businessId, role }, id, body);
  }

  @Patch(':conversationId/state')
  state(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Param('conversationId') id: string,
    @Body() body: ConversationActionDto,
  ) {
    return this.service.state({ email: request.adminSession!.email, businessId, role }, id, body);
  }

  @Put('config')
  configure(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: ChannelConfigDto,
  ) {
    return this.service.configure({ email: request.adminSession!.email, businessId, role }, body);
  }
}

@Controller(CONVERSATIONS_PATH)
@BusinessAdminOnly()
@UseInterceptors(NoStoreInterceptor)
export class PipelineAppointmentsController {
  constructor(private readonly agenda: PipelineAppointmentsService) {}

  @Get('pipeline/appointments')
  appointments(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
  ) {
    return this.agenda.list({ email: request.adminSession!.email, businessId, role });
  }

  @Put('pipeline/appointments')
  linkAppointment(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: keyof typeof ROLES,
    @Body() body: AppointmentLinkDto,
  ) {
    return this.agenda.setLink({ email: request.adminSession!.email, businessId, role }, body);
  }
}
