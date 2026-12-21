import { Body, Controller, Get, Headers, Param, Post, Query, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { PublicBookingService } from '../application/public-booking.service';
import { PublicAppointmentDto, PublicSlotsDto } from './public-booking.dto';

@Controller('agendamiento/public/:businessId')
@UseInterceptors(NoStoreInterceptor)
@Throttle({ default: { limit: 30, ttl: 60_000 } })
export class PublicBookingController {
  constructor(private readonly booking: PublicBookingService) {}

  @Get()
  open(@Param('businessId') businessId: string) {
    return this.booking.open(businessId);
  }

  @Get('slots')
  slots(@Param('businessId') businessId: string, @Query() query: PublicSlotsDto) {
    return this.booking.slots(businessId, query.professionalId, query.date);
  }

  @Post('appointments')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(
    @Param('businessId') businessId: string,
    @Body() body: PublicAppointmentDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.booking.create(businessId, body, key);
  }
}
