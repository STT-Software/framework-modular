import { Body, Controller, Get, Headers, Param, Post, Put, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { RequiresBusinessModule } from '../../business-access/public';
import { StorefrontService } from '../application/storefront.service';
import { PEDIDOS_MODULE_ID } from '../domain/catalog';
import { PublishCatalogDto, StorefrontOrderDto } from './dto/storefront.dto';

@Controller('pedidos/businesses/:businessId/catalog')
@RequiresBusinessModule(PEDIDOS_MODULE_ID)
@UseInterceptors(NoStoreInterceptor)
export class PedidosCatalogController {
  constructor(private readonly shop: StorefrontService) {}

  @Get()
  get(@Param('businessId') businessId: string) {
    return this.shop.getCatalog(businessId);
  }

  @Put()
  publish(@Param('businessId') businessId: string, @Body() dto: PublishCatalogDto) {
    return this.shop.publish(businessId, dto);
  }
}

@Controller('pedidos/storefront/:businessId')
@UseInterceptors(NoStoreInterceptor)
export class StorefrontController {
  constructor(private readonly shop: StorefrontService) {}

  @Get()
  get(@Param('businessId') businessId: string) {
    return this.shop.storefront(businessId);
  }

  @Get('orders/:id')
  checkout(@Param('businessId') businessId: string, @Param('id') id: string) {
    return this.shop.checkout(businessId, id);
  }

  @Post('orders')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  order(
    @Param('businessId') businessId: string,
    @Body() dto: StorefrontOrderDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.shop.placeOrder(businessId, dto, key);
  }
}
