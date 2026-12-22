import { Controller, Get, Param, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { TurnosTrackingService } from '../application/turnos-tracking.service';

@Controller('turnos/tracking/:token')
@UseInterceptors(NoStoreInterceptor)
export class TurnosTrackingController {
  constructor(private readonly tracking: TurnosTrackingService) {}

  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  read(@Param('token') token: string) {
    return this.tracking.customerView(token);
  }
}
