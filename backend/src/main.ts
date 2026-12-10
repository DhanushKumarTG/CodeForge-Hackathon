import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AppConfig } from './config/app-config.service';
import { runMigrations } from './database/migrator';
import { DataSource } from 'typeorm';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  const cfg = app.get(AppConfig);
  const levels = ['error', 'warn', 'log', 'debug', 'verbose'] as const;
  app.useLogger([...levels].slice(0, levels.indexOf(cfg.get('LOG_LEVEL')) + 1));

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '100kb' });
  app.use((req: Request & { id?: string }, res: Response, next: NextFunction) => {
    req.id = (req.header('x-request-id') ?? '').slice(0, 64) || randomUUID();
    res.setHeader('x-request-id', req.id);
    next();
  });
  app.enableCors({
    origin: cfg.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['content-type', 'x-metamate-client', 'x-request-id'],
  });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  // Keep the schema current on every start. Safe to repeat.
  const applied = await runMigrations(app.get(DataSource));
  if (applied.length) Logger.log(`Applied migrations: ${applied.join(', ')}`, 'Database');

  await app.listen(cfg.get('PORT'), cfg.get('HOST'));
  Logger.log(`${cfg.get('APP_NAME')} API listening on http://${cfg.get('HOST')}:${cfg.get('PORT')}/api`, 'Bootstrap');
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});











