import { Module, OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalendarBusyBlock, OAuthConnection } from '../../database/entities';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { TenantsModule } from '../tenants/tenants.module';
import { UsersModule } from '../users/users.module';
import { FreeBusyService } from './free-busy.service';
import { GoogleProvider } from './google.provider';
import { MicrosoftProvider } from './microsoft.provider';
import { OAuthController } from './oauth.controller';
import { OAuthService } from './oauth.service';

/**
 * OAuth providers are registered here. To enable Microsoft later, implement microsoft.provider.ts
 * and keep the registration below — no controller or service changes are needed.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([OAuthConnection, CalendarBusyBlock]),
    AuditModule,
    AuthModule,
    UsersModule,
    TenantsModule,
  ],
  controllers: [OAuthController],
  providers: [OAuthService, FreeBusyService, GoogleProvider, MicrosoftProvider],
  exports: [OAuthService, FreeBusyService],
})
export class OAuthModule implements OnModuleInit {
  constructor(
    private readonly oauth: OAuthService,
    private readonly google: GoogleProvider,
    private readonly microsoft: MicrosoftProvider,
  ) {}

  onModuleInit(): void {
    this.oauth.register(this.google);
    this.oauth.register(this.microsoft);
  }
}
