import type { ConfigService } from '@nestjs/config';

export function isNectoInternalLocalAccessEnabled(config: ConfigService): boolean {
  return config.get<string>('NODE_ENV')?.trim() === 'development'
    && config.get<string>('NECTO_INTERNAL_LOCAL_ACCESS')?.trim() === 'true';
}
