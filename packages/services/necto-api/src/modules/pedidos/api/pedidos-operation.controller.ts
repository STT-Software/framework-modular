import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseEnumPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { BusinessAdminOnly, type AdminRequest } from '../../business-access/public';
import { PedidosOperationService } from '../application/pedidos-operation.service';
import {
  CancelPedidosOrderDto,
  CloseOrderDeliveryDto,
  CreatePedidosOrderDto,
  OpenIncidentDto,
  ResolveIncidentDto,
  RecordDeliveryFailureDto,
  RecordOrderPaymentDto,
  SaveBoardLayoutDto,
  SchedulePedidosOrderDto,
  TransitionPedidosOrderDto,
  UpdateOrderLogisticsDto,
  UpsertCustomerAddressDto,
} from './dto/pedidos-operation.dto';
import {
  toPedidosCustomerAddressResponse,
  toPedidosOrderResponse,
  toPedidosPaymentJournalResponse,
  toPedidosWorkspaceResponse,
} from './pedidos-operation.response';

const ROLES = { admin: 'admin', operator: 'operator' } as const;
type OperationRole = keyof typeof ROLES;

/**
 * Operational endpoints for Pedidos, shared by business administrators (`admin`) and assigned operators (`operator`).
 * Authenticated via `@BusinessAdminOnly()`, with live role and stage enforcement performed inside `PedidosOperationService`.
 */
@Controller('pedidos/businesses/:businessId/operation/:role')
@BusinessAdminOnly()
@UseInterceptors(NoStoreInterceptor)
export class PedidosOperationController {
  constructor(private readonly operation: PedidosOperationService) {}

  private caller(request: AdminRequest, businessId: string, role: OperationRole) {
    return { email: request.adminSession!.email, businessId, role };
  }

  @Get()
  async workspace(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
  ) {
    return toPedidosWorkspaceResponse(await this.operation.listWorkspace(this.caller(request, businessId, role)));
  }

  @Put('board-layout')
  saveBoardLayout(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Body() body: SaveBoardLayoutDto,
  ) {
    return this.operation.saveBoardLayout(this.caller(request, businessId, role), body.expectedVersion, body.columns);
  }

  @Get('incidents')
  async listIncidents(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
  ) {
    return this.operation.listIncidents(this.caller(request, businessId, role));
  }

  @Get('incidents/:incidentId')
  async getIncident(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('incidentId') incidentId: string,
  ) {
    return this.operation.getIncident(this.caller(request, businessId, role), incidentId);
  }

  @Patch('incidents/:incidentId/open')
  async openIncident(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('incidentId') incidentId: string,
    @Body() body: OpenIncidentDto,
  ) {
    const { order, incident } = await this.operation.openIncident(this.caller(request, businessId, role), incidentId, body);
    return { order: toPedidosOrderResponse(order), incident };
  }

  @Post('incidents/:incidentId/resolve')
  @HttpCode(200)
  async resolveIncident(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('incidentId') incidentId: string,
    @Body() body: ResolveIncidentDto,
  ) {
    const { order, incident } = await this.operation.resolveIncident(this.caller(request, businessId, role), incidentId, body);
    return { order: toPedidosOrderResponse(order), incident };
  }

  @Get('orders')
  async listOrders(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
  ) {
    const orders = await this.operation.listOrders(this.caller(request, businessId, role));
    return orders.map(toPedidosOrderResponse);
  }

  @Post('orders')
  @HttpCode(201)
  async createOrder(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Body() body: CreatePedidosOrderDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const order = await this.operation.createOrder(this.caller(request, businessId, role), body, idempotencyKey);
    return toPedidosOrderResponse(order);
  }

  @Get('orders/creation-status')
  async verifyOrderCreation(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const order = await this.operation.verifyOrderCreation(this.caller(request, businessId, role), idempotencyKey);
    return { order: order ? toPedidosOrderResponse(order) : null };
  }

  @Get('orders/:orderId')
  async getOrder(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
  ) {
    const { order, journal } = await this.operation.getOrder(this.caller(request, businessId, role), orderId);
    return {
      order: toPedidosOrderResponse(order),
      journal: journal.map(toPedidosPaymentJournalResponse),
    };
  }

  @Patch('orders/:orderId/stage')
  async transitionOrder(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: TransitionPedidosOrderDto,
  ) {
    const order = await this.operation.transitionOrder(this.caller(request, businessId, role), orderId, body);
    return toPedidosOrderResponse(order);
  }

  @Patch('orders/:orderId/logistics')
  async updateLogistics(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: UpdateOrderLogisticsDto,
  ) {
    const order = await this.operation.updateLogistics(this.caller(request, businessId, role), orderId, body);
    return toPedidosOrderResponse(order);
  }

  @Patch('orders/:orderId/schedule')
  async scheduleOrder(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: SchedulePedidosOrderDto,
  ) {
    const order = await this.operation.scheduleOrder(this.caller(request, businessId, role), orderId, body);
    return toPedidosOrderResponse(order);
  }

  @Post('orders/:orderId/delivery-failures')
  @HttpCode(200)
  async recordDeliveryFailure(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: RecordDeliveryFailureDto,
  ) {
    const order = await this.operation.recordDeliveryFailure(this.caller(request, businessId, role), orderId, body);
    return toPedidosOrderResponse(order);
  }

  @Post('orders/:orderId/close-delivery')
  @HttpCode(200)
  async closeDelivery(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: CloseOrderDeliveryDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const { order, journalEntry } = await this.operation.closeDelivery(
      this.caller(request, businessId, role),
      orderId,
      body,
      idempotencyKey,
    );
    return {
      order: toPedidosOrderResponse(order),
      ...(journalEntry ? { journalEntry: toPedidosPaymentJournalResponse(journalEntry) } : {}),
    };
  }

  @Post('orders/:orderId/payment')
  @HttpCode(200)
  async recordPayment(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: RecordOrderPaymentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const { order, journalEntry } = await this.operation.recordPayment(
      this.caller(request, businessId, role),
      orderId,
      body,
      idempotencyKey,
    );
    return {
      order: toPedidosOrderResponse(order),
      ...(journalEntry ? { journalEntry: toPedidosPaymentJournalResponse(journalEntry) } : {}),
    };
  }

  @Post('orders/:orderId/cancel')
  @HttpCode(200)
  async cancelOrder(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Param('orderId') orderId: string,
    @Body() body: CancelPedidosOrderDto,
  ) {
    const order = await this.operation.cancelOrder(this.caller(request, businessId, role), orderId, body);
    return toPedidosOrderResponse(order);
  }

  @Get('addresses')
  async listAddresses(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Query('phone') phone?: string,
  ) {
    const addresses = await this.operation.listAddresses(this.caller(request, businessId, role), phone);
    return addresses.map(toPedidosCustomerAddressResponse);
  }

  @Put('addresses')
  async upsertAddress(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Body() body: UpsertCustomerAddressDto,
  ) {
    const address = await this.operation.upsertAddress(this.caller(request, businessId, role), body);
    return toPedidosCustomerAddressResponse(address);
  }

  @Get('journal')
  async listJournal(
    @Req() request: AdminRequest,
    @Param('businessId') businessId: string,
    @Param('role', new ParseEnumPipe(ROLES)) role: OperationRole,
    @Query('orderId') orderId?: string,
  ) {
    const entries = await this.operation.listJournal(this.caller(request, businessId, role), orderId);
    return entries.map(toPedidosPaymentJournalResponse);
  }
}
