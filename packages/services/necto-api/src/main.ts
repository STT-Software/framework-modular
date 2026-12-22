import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { json, Router } from 'express';
import compression from 'compression';
import { AppModule } from './app.module';
import { isNectoInternalLocalAccessEnabled } from './platform/config/necto-internal-local-access';
import { validationExceptionFactory } from './platform/errors/validation-exception.factory';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Enable HTTP response compression (gzip/deflate) to drastically reduce wire payload sizes.
  app.use(compression());
  // Limit the larger payload allowance to catalog publications with embedded photos.
  app.use('/pedidos/businesses/:businessId/catalog', Router().use(json({ limit: '6mb' })));

  // Validates and normalizes the body using the DTOs; rejects undeclared fields.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  // Frontend origin (by default, the web app dev server).
  // `credentials` lets the browser send the administrator's session cookie when the web app is on another origin.
  app.enableCors({ origin: config.get<string>('CORS_ORIGIN', 'http://localhost:6020'), credentials: true, exposedHeaders: ['Retry-After'] });

  const port = config.get<number>('PORT', 8080);
  if (isNectoInternalLocalAccessEnabled(config)) {
    await app.listen(port, '127.0.0.1');
  } else {
    await app.listen(port);
  }
  Logger.log(`necto-api listening on port ${port}`, 'Bootstrap');
}

void bootstrap();
