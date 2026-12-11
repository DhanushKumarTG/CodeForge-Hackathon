import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AppConfig } from "../../config/app-config.service";
import {
  AuthedRequest,
  IS_PUBLIC,
  OPTIONAL_AUTH,
  REQUIRED_PERMISSIONS,
} from "../../common/decorators";
import { Permission } from "../../common/permissions";
import { UsersService } from "../users/users.service";
import { AuthService } from "./auth.service";

/** Reads the session cookie, verifies it, and attaches the current user. Skipped on @Public() routes. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly cfg: AppConfig,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    const optionalAuth = this.reflector.getAllAndOverride<boolean>(
      OPTIONAL_AUTH,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (isPublic && !optionalAuth) return true;

    const req = ctx
      .switchToHttp()
      .getRequest<AuthedRequest & { cookies?: Record<string, string> }>();
    const token = req.cookies?.[this.cfg.get("COOKIE_NAME")];
    if (!token && optionalAuth) return true;
    if (!token) throw new UnauthorizedException("Please sign in");
    try {
      const payload = await this.auth.verify(token);
      const user = await this.users.loadAuthUser(payload.sub);
      if (!user || user.entityId !== payload.eid)
        throw new UnauthorizedException("Please sign in again");
      req.user = user;
      return true;
    } catch {
      throw new UnauthorizedException("Please sign in again");
    }
  }
}

/** Enforces @RequirePermission(). A caller needs at least one of the listed permissions. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[] | undefined>(
      REQUIRED_PERMISSIONS,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!required?.length) return true;
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user || !required.some((p) => user.permissions.includes(p))) {
      throw new ForbiddenException("You do not have access to this");
    }
    return true;
  }
}

/**
 * Cross-site request protection for cookie sessions. Browsers cannot add a custom header to a
 * cross-site form post, and CORS blocks it for scripts, so requiring it stops forged requests.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly cfg: AppConfig,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx
      .switchToHttp()
      .getRequest<AuthedRequest & { cookies?: Record<string, string> }>();
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
    if (!req.cookies?.[this.cfg.get("COOKIE_NAME")]) return true;
    if (req.header("x-metamate-client") !== "web")
      throw new ForbiddenException("Request was not sent by the MetaMate app");
    return true;
  }
}
