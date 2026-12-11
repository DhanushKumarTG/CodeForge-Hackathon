import { ForbiddenException } from "@nestjs/common";
import type { AuthUser } from "../../common/decorators";
import { MeetingsController } from "./meetings.controller";
import { MeetingsService } from "./meetings.service";

const productId = "f2f17e4f-f68d-497c-98ac-9562bd9b8deb";
const origin = "https://product.example";

const manager: AuthUser = {
  id: "user-id",
  entityId: "entity-id",
  fullName: "Product Manager",
  username: "manager",
  email: "manager@example.test",
  roleKeys: [],
  permissions: ["product.manage"],
};

describe("MeetingsController.createForWebsite", () => {
  const meetings = {
    create: jest.fn(),
    createFromWebsite: jest.fn(),
  };
  const controller = new MeetingsController(
    meetings as unknown as MeetingsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it("creates a project-owned session for an authenticated manager", async () => {
    await controller.createForWebsite(productId, origin, {
      user: manager,
    });

    expect(meetings.create).toHaveBeenCalledWith(manager, productId);
    expect(meetings.createFromWebsite).not.toHaveBeenCalled();
  });

  it("uses origin validation for an anonymous website caller", async () => {
    await controller.createForWebsite(productId, origin, {});

    expect(meetings.createFromWebsite).toHaveBeenCalledWith(productId, origin);
    expect(meetings.create).not.toHaveBeenCalled();
  });

  it("rejects authenticated callers without product management permission", () => {
    const viewer: AuthUser = { ...manager, permissions: [] };

    expect(() =>
      controller.createForWebsite(productId, origin, {
        user: viewer,
      }),
    ).toThrow(ForbiddenException);
    expect(meetings.create).not.toHaveBeenCalled();
  });
});
