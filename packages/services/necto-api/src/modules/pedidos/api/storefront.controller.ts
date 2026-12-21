import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Post, Put, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CatalogService } from '../application/catalog.service';
import { CATALOG_FILE_MAX_BYTES, type ImageUpload } from '../domain/catalog-files';
import { Throttle } from '@nestjs/throttler';
import { NoStoreInterceptor } from '../../../platform/http/no-store.interceptor';
import { RequiresBusinessModule } from '../../business-access/public';
import { StorefrontService } from '../application/storefront.service';
import { PEDIDOS_MODULE_ID } from '../domain/catalog';
import { CatalogDraftDto, CatalogUploadDto, PublishCatalogDto, StorefrontOrderDto } from './dto/storefront.dto';

function stream({ data, contentType }: { data: Buffer; contentType: string }) {
  return new StreamableFile(data, { type: contentType, length: data.length });
}

@Controller('pedidos/businesses/:businessId/catalog')
@RequiresBusinessModule(PEDIDOS_MODULE_ID)
@UseInterceptors(NoStoreInterceptor)
export class PedidosCatalogController {
  constructor(private readonly catalogs: CatalogService) {}

  @Get()
  get(@Param('businessId') businessId: string) {
    return this.catalogs.get(businessId);
  }

  @Put()
  publish(@Param('businessId') businessId: string, @Body() dto: PublishCatalogDto) {
    return this.catalogs.publish(businessId, dto);
  }

  @Put('draft')
  draft(@Param('businessId') businessId: string, @Body() dto: CatalogDraftDto) {
    return this.catalogs.saveDraft(businessId, dto);
  }

  @Post('files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CATALOG_FILE_MAX_BYTES, files: 1, fields: 1 } }))
  upload(@Param('businessId') businessId: string, @Body() dto: CatalogUploadDto, @UploadedFile() file?: ImageUpload) {
    return this.catalogs.upload(businessId, dto.folder, file);
  }

  @Get('files/:fileId')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('businessId') businessId: string, @Param('fileId') fileId: string) {
    return stream(await this.catalogs.file(businessId, fileId));
  }

  @Delete('files/:fileId')
  @HttpCode(204)
  remove(@Param('businessId') businessId: string, @Param('fileId') fileId: string) {
    return this.catalogs.remove(businessId, fileId);
  }
}

@Controller('pedidos/storefront/:businessId')
@UseInterceptors(NoStoreInterceptor)
export class StorefrontController {
  constructor(private readonly shop: StorefrontService, private readonly catalogs: CatalogService) {}

  @Get('files/:fileId')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('businessId') businessId: string, @Param('fileId') fileId: string) {
    return stream(await this.catalogs.publicFile(businessId, fileId));
  }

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
