import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import type { Request } from "express";
import type { Permission } from "./permissions";

export const IS_PUBLIC = "isPublic";
export const OPTIONAL_AUTH = "optionalAuth";
export const REQUIRED_PERMISSIONS = "requiredPermissions";

/** Skips the global login check. Use only for sign-in, sign-up and the prospect demo links. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Attempts session authentication when a cookie is present, but permits anonymous requests. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH, true);

/** The caller needs at least one of these permissions. */
export const RequirePermission = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

export interface AuthUser {
  id: string;
  entityId: string;
  fullName: string;
  username: string;
  email: string;
  roleKeys: string[];
  permissions: Permission[];
}

export type AuthedRequest = Request & { user?: AuthUser };

/** Like CurrentUser but for @OptionalAuth() routes, where an anonymous visitor is allowed. */
export const OptionalCurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    return req.user;
  },
);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.user)
      throw new Error("CurrentUser used on a route without authentication");
    return req.user;
  },
);
