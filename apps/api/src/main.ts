import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { MAX_PHOTO_BYTES } from './verification/verification.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Behind a hosting proxy every request arrives from the proxy's address.
  // Trusting the configured number of hops makes req.ip the client's address,
  // which the rate limiter keys on; otherwise all users share one bucket.
  // Left at 0 when the API is reached directly, because then
  // X-Forwarded-For is client-controlled and could be spoofed.
  const trustProxy = app.get(ConfigService).get<number>('TRUST_PROXY', 0);
  if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
  }

  // Cookie parser — required for refresh token HttpOnly cookies
  app.use(cookieParser());

  // Verification selfies are posted as raw JPEG bytes (smaller than base64
  // JSON, and the default JSON limit is 100 KB).
  app.useBodyParser('raw', { type: 'image/jpeg', limit: MAX_PHOTO_BYTES });

  // Global prefixes and versioning could go here
  app.setGlobalPrefix('api/v1');

  // Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Global Exceptions Filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Swagger Documentation Setup
  const config = new DocumentBuilder()
    .setTitle('Blue-Box API')
    .setDescription('The Blue-Box API documentation')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  // CORS — credentials: true is required for cookies
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  });

  await app.listen(process.env.PORT || 3000);
}
void bootstrap();
