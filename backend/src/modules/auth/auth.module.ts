import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TenantsModule } from '../tenants/tenants.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CsrfGuard, JwtAuthGuard, PermissionsGuard } from './guards';

@Global()
@Module({
  imports: [JwtModule.register({}), UsersModule, TenantsModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, PermissionsGuard, CsrfGuard],
  exports: [AuthService, JwtAuthGuard, PermissionsGuard, CsrfGuard],
})
export class AuthModule {}
