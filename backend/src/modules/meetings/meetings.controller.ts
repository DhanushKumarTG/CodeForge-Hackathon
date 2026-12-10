import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { z } from "zod";
import {
  AuthUser,
  AuthedRequest,
  CurrentUser,
  OptionalAuth,
  Public,
  RequirePermission,
} from "../../common/decorators";
import { Strict } from "../../common/throttle";
import { ZodPipe } from "../../common/zod.pipe";
import { MeetingsService } from "./meetings.service";

const publicToken = z
  .string()
  .regex(/^[A-Za-z0-9_-]{40,60}$/, "Invalid meeting link");
const publicTokenPipe = new ZodPipe(publicToken);
const joinSchema = z.object({ name: z.string().trim().min(1).max(80) });

@Controller()
export class MeetingsController {
  constructor(private readonly meetings: MeetingsService) {}

  @Get("products/:productId/meetings")
  @RequirePermission("product.read")
  list(
    @CurrentUser() me: AuthUser,
    @Param("productId", ParseUUIDPipe) productId: string,
  ) {
    return this.meetings.list(me.entityId, productId);
  }

  @Post("products/:productId/meetings")
  @RequirePermission("product.manage")
  create(
    @CurrentUser() me: AuthUser,
    @Param("productId", ParseUUIDPipe) productId: string,
  ) {
    return this.meetings.create(me, productId);
  }

  @Post("public/products/:productId/meetings")
  @Public()
  @Strict()
  @Throttle({ strict: { limit: 5, ttl: 60_000 } })
  createFromWebsite(
    @Param("productId", ParseUUIDPipe) productId: string,
    @Headers("origin") origin: string | undefined,
  ) {
    return this.meetings.createFromWebsite(productId, origin);
  }

  @Post("meeting/create/:productId")
  @Public()
  @OptionalAuth()
  @Strict()
  @Throttle({ strict: { limit: 5, ttl: 60_000 } })
  createForWebsite(
    @Param("productId", ParseUUIDPipe) productId: string,
    @Headers("origin") origin: string | undefined,
    @Req() request: Pick<AuthedRequest, "user">,
  ) {
    if (request.user) {
      if (!request.user.permissions.includes("product.manage")) {
        throw new ForbiddenException("You do not have access to this");
      }
      return this.meetings.create(request.user, productId);
    }
    return this.meetings.createFromWebsite(productId, origin);
  }

  @Post("products/:productId/meetings/:meetingId/end")
  @RequirePermission("product.manage")
  end(
    @CurrentUser() me: AuthUser,
    @Param("productId", ParseUUIDPipe) productId: string,
    @Param("meetingId", ParseUUIDPipe) meetingId: string,
  ) {
    return this.meetings.end(me.entityId, productId, meetingId);
  }

  @Get("meetings/:token")
  @Public()
  details(@Param("token", publicTokenPipe) token: string) {
    return this.meetings.details(token);
  }

  @Post("meetings/:token/join")
  @Public()
  @Strict()
  join(
    @Param("token", publicTokenPipe) token: string,
    @Body(new ZodPipe(joinSchema)) body: z.infer<typeof joinSchema>,
  ) {
    return this.meetings.join(token, body.name);
  }
}
