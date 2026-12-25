import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });
  app.useBodyParser('json', { limit: '2mb' });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, stopAtFirstError: true }));
  const express = app.getHttpAdapter().getInstance();
  express.disable('x-powered-by');
  express.use((_req: unknown, res: { setHeader: (name: string, value: string) => void }, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  const origins = (process.env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : false, credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id', 'X-Locale'] });
  const document = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('MadaTaobao API')
    .setDescription(`Bilingual REST API. Locale selection order: X-Locale, authenticated user preference, Accept-Language, then French.\n\nFrench error example: {"success":false,"code":"AUTH_INVALID_CREDENTIALS","message":"Identifiants incorrects.","locale":"fr"}\n\nMalagasy error example (send X-Locale: mg): {"success":false,"code":"AUTH_INVALID_CREDENTIALS","message":"Tsy marina ny mombamomba ny fidirana.","locale":"mg"}`)
    .setVersion('1.0').addBearerAuth().build());
  if (process.env.NODE_ENV !== 'production') {
    SwaggerModule.setup('docs', app, document);
  }
  app.enableShutdownHooks();
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}
await bootstrap();
