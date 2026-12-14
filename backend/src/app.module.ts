import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { skipUnlessStrict } from './common/throttle';
import { AppConfig } from './config/app-config.service';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CsrfGuard, JwtAuthGuard, PermissionsGuard } from './modules/auth/guards';
import { AgentModule } from './modules/agent/agent.module';
import { CallsModule } from './modules/calls/calls.module';
import { HealthModule } from './modules/health/health.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { OAuthModule } from './modules/oauth/oauth.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { ProductsModule } from './modules/products/products.module';
import { RolesModule } from './modules/roles/roles.module';
import { RoutingModule } from './modules/routing/routing.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { UsersModule } from './modules/users/users.module';
import { VoiceModule } from './modules/voice/voice.module';

@Module({
  imports: [
    AppConfigModule,
    DatabaseModule,
    ThrottlerModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (cfg: AppConfig) => [
        // Generous limit for normal use, including a prospect page polling every couple of seconds.
        { name: 'default', ttl: 60_000, limit: 600 },
        // Tight limit for sign-in, sign-up and public demo actions.
        { name: 'strict', ttl: cfg.get('LOGIN_RATE_LIMIT_WINDOW_SECONDS') * 1000, limit: cfg.get('LOGIN_RATE_LIMIT_MAX') * 6, skipIf: skipUnlessStrict },
      ],
    }),
    AuditModule,
    TenantsModule,
    UsersModule,
    AuthModule,
    RolesModule,
    RoutingModule,
    ProductsModule,
    AgentModule,
    CallsModule,
    MeetingsModule,
    OAuthModule,
    CalendarModule,
    VoiceModule,
    HealthModule,
  ],
  providers: [
    // Order matters: rate limit, request origin check, who you are, then what you may do.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
