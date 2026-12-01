import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Logger } from '@nestjs/common';
import { AppModule } from '@/app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // Surface async errors (background jobs, streams, timers) in the logs instead
  // of silently dropping them. These never reach a client.
  process.on('unhandledRejection', (reason: unknown) => {
    const logger = new Logger('Process');
    logger.error(
      `Unhandled promise rejection: ${reason instanceof Error ? reason.message : String(reason)}`,
      reason instanceof Error ? reason.stack : undefined,
    );
  });

  app.useBodyParser('json', { limit: '50mb' });
  app.useBodyParser('urlencoded', { limit: '50mb', extended: true });

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          // 'unsafe-inline' is retained because the Scalar API reference
          // (/api/docs) embeds inline scripts. Remove once the docs UI can
          // be served with a nonce or hash.
          scriptSrc: ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net'],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            'cdn.jsdelivr.net',
            'fonts.googleapis.com',
          ],
          fontSrc: ["'self'", 'fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'cdn.jsdelivr.net'],
          connectSrc: ["'self'"],
          workerSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      // Frontend runs on a different origin (e.g. :3000 vs API :3001), so
      // images/files served by /api/uploads/* must be embeddable cross-origin.
      // Helmet defaults to `same-origin` which triggers
      // ERR_BLOCKED_BY_RESPONSE.NotSameOrigin when an <img> on the frontend
      // loads from the API. Per-route `cross-origin` headers are also set in
      // uploads.controller.ts as a defense-in-depth.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  // Parse comma-separated origins from APP_URL
  const allowedOrigins = (process.env.APP_URL ?? 'http://localhost:3000')
    .split(',')
    .map((url) => url.trim());

  const isProduction = process.env.NODE_ENV === 'production';

  app.enableCors({
    // In development, reflect any request origin (effectively no CORS check)
    // so the API can be tested from any tunnel domain (e.g. ngrok).
    // Production keeps the strict APP_URL allowlist.
    origin: isProduction ? allowedOrigins : true,
    credentials: true,
  });

  app.setGlobalPrefix('api');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) => {
        const fields = errors.map((e) => {
          const first = Object.values(e.constraints ?? {})[0];
          // Derive i18n key per field for frontend translation granularity
          const constraintKey = Object.keys(e.constraints ?? {})[0];
          return {
            field: e.property,
            message: first ?? 'Invalid value',
            i18nKey: `validation.${e.property}.${constraintKey ?? 'invalid'}`,
          };
        });
        return new BadRequestException({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: fields.map((f) => f.message).join(', '),
          error: 'Bad Request',
          i18nKey: 'errors.VALIDATION_FAILED',
          details: { fields },
        });
      },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Pharma Platform API')
    .setDescription('Multi-tenant pharmacy procurement REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  app.use('/api/docs', apiReference({ spec: { content: document } }));

  const port = process.env.APP_PORT ?? 3001;
  await app.listen(port);
  console.log(`started on http://localhost:${port}`);
  console.log(`API Docs (Scalar): http://localhost:${port}/api/docs`);
}

void bootstrap();
