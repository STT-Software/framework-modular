import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601,
  IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { CATALOG_IMAGE_URL } from '../../domain/catalog-files';
import type { CatalogDraft, CatalogProduct, CatalogPublication, StorefrontOrder } from '../../domain/storefront';

class ProductDto implements CatalogProduct {
  @Matches(/^[a-zA-Z0-9_-]{1,64}$/) id: string;
  @IsString() @Matches(/\S/) @MaxLength(160) name: string;
  @IsString() @MaxLength(120) category: string;
  @IsString() @MaxLength(3000) description: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000_000) price: number;
  @IsBoolean() available: boolean;
  @IsISO8601() createdAt: string;
  @ValidateIf((_, value) => value !== undefined) @MaxLength(2048) @Matches(CATALOG_IMAGE_URL) image?: string;
  @ValidateIf((_, value) => value !== undefined) @IsArray() @ArrayMaxSize(10)
  @MaxLength(2048, { each: true }) @Matches(CATALOG_IMAGE_URL, { each: true })
  gallery?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(120, { each: true })
  variants?: string[];
}

class CatalogProductsDto {
  @IsArray() @ArrayMaxSize(1000) @ArrayUnique((item: ProductDto) => item?.id)
  @ValidateNested({ each: true }) @Type(() => ProductDto)
  products: ProductDto[];
}

export class PublishCatalogDto extends CatalogProductsDto implements CatalogPublication {
  @IsInt() @Min(0) version: number;
  @ValidateIf((_, value) => value !== undefined) @IsInt() @Min(0) draftVersion?: number;
}

export class CatalogDraftDto extends CatalogProductsDto implements CatalogDraft {
  @IsInt() @Min(0) draftVersion: number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ArrayUnique((name: unknown) => typeof name === 'string' ? name.trim().toLowerCase() : name)
  @Matches(/^\S(?:.*\S)?$/, { each: true }) @MaxLength(80, { each: true })
  folders: string[];
}

export class CatalogUploadDto {
  @ValidateIf((_, value) => value !== undefined) @IsString() @MaxLength(80) folder?: string;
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
