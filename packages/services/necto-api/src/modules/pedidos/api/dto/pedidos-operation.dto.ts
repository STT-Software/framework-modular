import { DEFAULT_BOARD_STAGE_IDS, MAX_BOARD_COLUMNS, type OrderBoardColumn } from '../../domain/board-layout';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsUUID,
  IsNumber,
  IsObject,
  Max,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CANCELLATION_CAUSES,
  DELIVERY_FAILURE_MOTIVES,
  DELIVERY_FAILURE_OUTCOMES,
  INCIDENT_RESOLUTIONS,
  type IncidentResolution,
  ORDER_CHANNELS,
  ORDER_MODALITIES,
  ORDER_PAYMENT_METHODS,
  ORDER_STAGES,
  RETURN_STATUSES,
  type CancellationCause,
  type DeliveryFailureMotive,
  type DeliveryFailureOutcome,
  type OrderChannel,
  type OrderModality,
  type OrderPaymentMethod,
  type OrderStage,
  type ReturnStatus,
} from '../../domain/order';

class BoardColumnDto implements OrderBoardColumn {
  @IsString()
  id: string;

  @IsString()
  label: string;

  @IsString()
  color: string;

  @IsBoolean()
  isDefault: boolean;
}

export class SaveBoardLayoutDto {
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER - 1)
  expectedVersion: number;

  @IsArray()
  @ArrayMinSize(DEFAULT_BOARD_STAGE_IDS.length)
  @ArrayMaxSize(MAX_BOARD_COLUMNS)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => BoardColumnDto)
  columns: BoardColumnDto[];
}

export class OrderItemDto {
  @IsOptional()
  @IsString({ message: 'id must be text' })
  @MaxLength(64)
  id?: string;

  @IsOptional()
  @IsString({ message: 'productId must be text' })
  @MaxLength(64)
  productId?: string;

  @IsString({ message: 'name must be text' })
  @MaxLength(160)
  name: string;

  @IsOptional()
  @IsString({ message: 'variant must be text' })
  @MaxLength(120)
  variant?: string;

  @IsInt({ message: 'quantity must be a whole number' })
  @Min(1, { message: 'quantity must be at least 1' })
  quantity: number;

  @IsNumber({}, { message: 'unitPrice must be a number' })
  @Min(0, { message: 'unitPrice must be at least 0' })
  unitPrice: number;

  @IsOptional()
  @IsString({ message: 'image must be text' })
  @MaxLength(500)
  image?: string;
}

export class OrderExtraChargeDto {
  @IsOptional()
  @IsString({ message: 'id must be text' })
  @MaxLength(64)
  id?: string;

  @IsString({ message: 'label must be text' })
  @MaxLength(120)
  label: string;

  @IsNumber({}, { message: 'amount must be a number' })
  amount: number;
}

export class OrderAddressDto {
  @IsString({ message: 'street must be text' })
  @MaxLength(200)
  street: string;

  @IsOptional()
  @IsString({ message: 'neighborhood must be text' })
  @MaxLength(120)
  neighborhood?: string;

  @IsOptional()
  @IsString({ message: 'reference must be text' })
  @MaxLength(200)
  reference?: string;

  @IsOptional()
  @IsString({ message: 'department must be text' })
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @IsString({ message: 'city must be text' })
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString({ message: 'notes must be text' })
  @MaxLength(300)
  notes?: string;
}

export class CreatePedidosOrderDto {
  @IsString({ message: 'customerName must be text' })
  @MaxLength(120)
  customerName: string;

  @IsString({ message: 'customerPhone must be text' })
  @MaxLength(60)
  customerPhone: string;

  @IsArray({ message: 'items must be a list' })
  @ArrayMinSize(1, { message: 'items must contain at least one item' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];

  @IsOptional()
  @IsArray({ message: 'extraCharges must be a list' })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => OrderExtraChargeDto)
  extraCharges?: OrderExtraChargeDto[];

  @IsOptional()
  @IsNumber({}, { message: 'shippingFee must be a number' })
  @Min(0, { message: 'shippingFee must be at least 0' })
  shippingFee?: number;

  @IsIn(ORDER_MODALITIES, { message: `modality must be one of: ${ORDER_MODALITIES.join(', ')}` })
  modality: OrderModality;

  @IsOptional()
  @IsString({ message: 'table must be text' })
  @MaxLength(60)
  table?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => OrderAddressDto)
  address?: OrderAddressDto;

  @IsOptional()
  @IsString({ message: 'carrier must be text' })
  @MaxLength(80)
  carrier?: string;

  @IsOptional()
  @IsString({ message: 'courierName must be text' })
  @MaxLength(100)
  courierName?: string;

  @IsOptional()
  @IsString({ message: 'trackingNumber must be text' })
  @MaxLength(100)
  trackingNumber?: string;

  @IsIn(ORDER_PAYMENT_METHODS, { message: `paymentMethod must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}` })
  paymentMethod: OrderPaymentMethod;

  @IsOptional()
  @IsBoolean({ message: 'paid must be true or false' })
  paid?: boolean;

  @IsOptional()
  @IsNumber({}, { message: 'paidWith must be a number' })
  @Min(0, { message: 'paidWith must be at least 0' })
  paidWith?: number;

  @IsOptional()
  @IsIn(ORDER_CHANNELS, { message: `channel must be one of: ${ORDER_CHANNELS.join(', ')}` })
  channel?: OrderChannel;

  @IsOptional()
  @IsUUID('4')
  conversationId?: string;

  @IsOptional()
  @IsISO8601({}, { message: 'scheduledFor must be an ISO-8601 timestamp' })
  scheduledFor?: string | null;

  @IsOptional()
  @IsBoolean({ message: 'urgent must be true or false' })
  urgent?: boolean;

  @IsOptional()
  @IsString({ message: 'notes must be text' })
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsBoolean({ message: 'confirmOnCreate must be true or false' })
  confirmOnCreate?: boolean;
}

export class TransitionPedidosOrderDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsIn(ORDER_STAGES, { message: `toStage must be one of: ${ORDER_STAGES.join(', ')}` })
  toStage: OrderStage;

  @IsOptional()
  @IsString({ message: 'note must be text' })
  @MaxLength(300)
  note?: string;
}

export class UpdateOrderLogisticsDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsOptional()
  @IsString({ message: 'carrier must be text' })
  @MaxLength(80)
  carrier?: string | null;

  @IsOptional()
  @IsString({ message: 'courierName must be text' })
  @MaxLength(100)
  courierName?: string | null;

  @IsOptional()
  @IsString({ message: 'trackingNumber must be text' })
  @MaxLength(100)
  trackingNumber?: string | null;
}

export class SchedulePedidosOrderDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsOptional()
  @IsISO8601({}, { message: 'scheduledFor must be an ISO-8601 timestamp' })
  scheduledFor?: string | null;
}

export class RecordDeliveryFailureDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsIn(DELIVERY_FAILURE_MOTIVES, { message: `motive must be one of: ${DELIVERY_FAILURE_MOTIVES.join(', ')}` })
  motive: DeliveryFailureMotive;

  @IsOptional()
  @IsString({ message: 'detail must be text' })
  @MaxLength(400)
  detail?: string;

  @IsIn(DELIVERY_FAILURE_OUTCOMES, { message: `outcome must be one of: ${DELIVERY_FAILURE_OUTCOMES.join(', ')}` })
  outcome: DeliveryFailureOutcome;

  @IsOptional()
  @IsIn(RETURN_STATUSES, { message: `returnStatus must be one of: ${RETURN_STATUSES.join(', ')}` })
  returnStatus?: ReturnStatus;

  @IsOptional()
  @IsInt({ message: 'unitsSent must be a whole number' })
  @Min(0, { message: 'unitsSent must be at least 0' })
  unitsSent?: number;

  @IsOptional()
  @IsInt({ message: 'unitsRecovered must be a whole number' })
  @Min(0, { message: 'unitsRecovered must be at least 0' })
  unitsRecovered?: number;

  @IsOptional()
  @IsInt({ message: 'unitsMissing must be a whole number' })
  @Min(0, { message: 'unitsMissing must be at least 0' })
  unitsMissing?: number;

  @IsOptional()
  @IsString({ message: 'evidence must be text' })
  @MaxLength(300)
  evidence?: string;
}

export class CloseOrderDeliveryDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsOptional()
  @IsNumber({}, { message: 'receivedAmount must be a number' })
  @Min(0, { message: 'receivedAmount must be at least 0' })
  receivedAmount?: number;

  @IsOptional()
  @IsString({ message: 'recipientName must be text' })
  @MaxLength(120)
  recipientName?: string;

  @IsOptional()
  @IsString({ message: 'cashCustodian must be text' })
  @MaxLength(120)
  cashCustodian?: string;

  @IsOptional()
  @IsString({ message: 'note must be text' })
  @MaxLength(300)
  note?: string;
}

export class RecordOrderPaymentDto {
  @IsOptional()
  @IsBoolean({ message: 'refund must be true or false' })
  refund?: boolean;

  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsBoolean({ message: 'paid must be true or false' })
  paid: boolean;

  @IsOptional()
  @IsIn(ORDER_PAYMENT_METHODS, { message: `paymentMethod must be one of: ${ORDER_PAYMENT_METHODS.join(', ')}` })
  paymentMethod?: OrderPaymentMethod;

  @IsOptional()
  @IsNumber({}, { message: 'receivedAmount must be a number' })
  @Min(0, { message: 'receivedAmount must be at least 0' })
  receivedAmount?: number;

  @IsOptional()
  @IsString({ message: 'cashCustodian must be text' })
  @MaxLength(120)
  cashCustodian?: string;

  @IsOptional()
  @IsString({ message: 'note must be text' })
  @MaxLength(300)
  note?: string;
}

export class CancelPedidosOrderDto {
  @IsInt({ message: 'expectedVersion must be a whole number' })
  @Min(1, { message: 'expectedVersion must be at least 1' })
  expectedVersion: number;

  @IsIn(CANCELLATION_CAUSES, { message: `cause must be one of: ${CANCELLATION_CAUSES.join(', ')}` })
  cause: CancellationCause;

  @IsOptional()
  @IsString({ message: 'reason must be text' })
  @MaxLength(400)
  reason?: string;
}

export class UpsertCustomerAddressDto {
  @IsString({ message: 'phone must be text' })
  @MaxLength(60)
  phone: string;

  @IsString({ message: 'customerName must be text' })
  @MaxLength(120)
  customerName: string;

  @ValidateNested()
  @Type(() => OrderAddressDto)
  address: OrderAddressDto;
}

export class OpenIncidentDto {
  @IsInt()
  @Min(1)
  expectedVersion: number;
}

export class ResolveIncidentDto extends OpenIncidentDto {
  @IsIn(INCIDENT_RESOLUTIONS)
  resolution: IncidentResolution;

  @IsString()
  @MinLength(10)
  @MaxLength(50)
  notes: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  recipientName: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(32)
  recipientPhone?: string;

  @ValidateIf((body, value) => body.resolution === 'date' || value !== undefined)
  @IsISO8601({ strict: true })
  @MaxLength(10)
  retryDate?: string;

  @ValidateIf((body, value) => body.resolution === 'new_address' || value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  newAddress?: string;

  @ValidateIf((body, value) => body.resolution === 'change_city' || value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  newCity?: string;
}
