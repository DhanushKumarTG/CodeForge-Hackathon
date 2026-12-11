import { describe, expect, it } from "vitest";
import { publicMeetingCreateUrl, publicMeetingDemoLink } from "@/lib/api";

describe("publicMeetingDemoLink", () => {
  const productId = "f2f17e4f-f68d-497c-98ac-9562bd9b8deb";

  it("builds a single frontend demo link from the app origin", () => {
    expect(publicMeetingDemoLink(productId, "https://app.metamate.test/")).toBe(
      `https://app.metamate.test/meeting/new/${productId}`,
    );
  });

  it("falls back to a relative route when no origin is available", () => {
    expect(publicMeetingDemoLink(productId)).toBe(`/meeting/new/${productId}`);
  });
});

describe("publicMeetingCreateUrl", () => {
  const productId = "f2f17e4f-f68d-497c-98ac-9562bd9b8deb";

  it("builds a full endpoint URL from the app origin when using relative /api", () => {
    expect(publicMeetingCreateUrl(productId, "https://app.metamate.test/")).toBe(
      `https://app.metamate.test/api/meeting/create/${productId}`,
    );
  });

  it("falls back to a relative /api path when no origin is available", () => {
    expect(publicMeetingCreateUrl(productId)).toBe(`/api/meeting/create/${productId}`);
  });
});
