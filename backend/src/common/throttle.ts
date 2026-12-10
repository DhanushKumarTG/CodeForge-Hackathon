import { ExecutionContext, SetMetadata } from '@nestjs/common';

export const STRICT_THROTTLE = 'strictThrottle';

/** Puts a route under the tighter "strict" rate limit (sign-in, sign-up and public demo actions). */
export const Strict = () => SetMetadata(STRICT_THROTTLE, true);

export const skipUnlessStrict = (ctx: ExecutionContext): boolean =>
  !Reflect.getMetadata(STRICT_THROTTLE, ctx.getHandler());
