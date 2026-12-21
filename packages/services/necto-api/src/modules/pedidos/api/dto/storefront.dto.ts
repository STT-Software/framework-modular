import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601,
  IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import type { CatalogProduct, PublishedCatalog, StorefrontOrder } from '../../domain/storefront';

class ProductDto implements CatalogProduct {
  @Matches(/^[a-zA-Z0-9_-]{1,64}$/) id: string;
  @IsString() @Matches(/\S/) @MaxLength(160) name: string;
  @IsString() @MaxLength(120) category: string;
  @IsString() @MaxLength(3000) description: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000_000) price: number;
  @IsBoolean() available: boolean;
  @IsISO8601() createdAt: string;
  @IsOptional() @IsString() @MaxLength(2_000_000) image?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(2_000_000, { each: true })
  gallery?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(120, { each: true })
  variants?: string[];
}

export class PublishCatalogDto implements PublishedCatalog {
  @IsInt() @Min(0) version: number;

  @IsArray() @ArrayMaxSize(1000) @ArrayUnique((item: ProductDto) => item?.id)
  @ValidateNested({ each: true }) @Type(() => ProductDto)
  products: ProductDto[];
}

class CartItemDto {
  @IsString() @MaxLength(64) productId: string;
  @IsInt() @Min(1) @Max(999) quantity: number;
  @IsOptional() @IsString() @MaxLength(120) variant?: string;
}

import { CustomerField, DeliveryAddressField } from './storefront-customer.decorator';

export class StorefrontOrderDto implements StorefrontOrder {
  @IsInt() @Min(1) catalogVersion: number;
  @IsInt() @Min(0) policyVersion: number;
  @CustomerField('customerName') customerName: string;
  @CustomerField('customerPhone') customerPhone: string;
  @IsIn(['delivery', 'pickup']) modality: 'delivery' | 'pickup';
  @DeliveryAddressField() address?: string;
  @IsBoolean() promotion: boolean;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({ each: true }) @Type(() => CartItemDto)
  items: CartItemDto[];
}
