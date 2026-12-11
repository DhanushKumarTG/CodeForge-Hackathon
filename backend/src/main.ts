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
import { browserOriginHost, productAllowsOrigin } from './common/origin';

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
  const corsOptions = {
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['content-type', 'x-metamate-client', 'x-request-id'],
  };
  app.enableCors((req, callback) => {
    const origin = req.header('origin');
    if (origin && cfg.corsOrigins.includes(origin)) {
      callback(null, { ...corsOptions, origin, credentials: true });
      return;
    }

    const path = req.path.match(
      /^\/api\/(?:public\/products\/([0-9a-f-]{36})\/meetings|meeting\/create\/([0-9a-f-]{36}))$/i,
    );
    const productId = path?.[1] ?? path?.[2];
    const host = browserOriginHost(origin);
    if (!origin || !productId || !host) {
      callback(null, { ...corsOptions, origin: false });
      return;
    }

    void app
      .get(DataSource)
      .query('select url, allowed_domains from products where id = $1', [productId])
      .then((rows: { url: string; allowed_domains: string[] }[]) => {
        const product = rows[0];
        const allowed =
          product &&
          productAllowsOrigin(host, product.url, product.allowed_domains ?? []);
        callback(null, {
          ...corsOptions,
          origin: allowed ? origin : false,
          credentials: false,
        });
      })
      .catch((error: unknown) => {
        Logger.error(
          `Public meeting CORS validation failed: ${error instanceof Error ? error.message : error}`,
          'CORS',
        );
        callback(error instanceof Error ? error : new Error('Public meeting CORS validation failed'), {
          ...corsOptions,
          origin: false,
        });
      });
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













