import { describe, expect, it } from "vitest";
import { fixNames, isEcho } from "@/components/app/call/useCallVoice";

describe("isEcho", () => {
  const said = "I want to get this right. Could you say a bit more? I can show the board.";

  it("drops MetaMate's own words heard back through the speakers", () => {
    expect(isEcho("could you say a bit more", said)).toBe(true);
    expect(isEcho("I can show the board", said)).toBe(true);
    expect(isEcho("say a bit more I can show", said)).toBe(true);
  });

  it("keeps what the person actually says", () => {
    expect(isEcho("how much does it cost for 25 users", said)).toBe(false);
    expect(isEcho("yes please", said)).toBe(false);
    expect(isEcho("show the board", said)).toBe(false);
    expect(isEcho("show me approvals", said)).toBe(false);
    expect(isEcho("can you show me the board", said)).toBe(false);
    expect(isEcho("show me approvals", undefined)).toBe(false);
  });
});

describe("fixNames", () => {
  it("turns what the browser hears back into product names", () => {
    expect(fixNames("show me mathematics", ["MetaMate"])).toBe("show me MetaMate");
    expect(fixNames("what does meta mate cost", [])).toBe("what does MetaMate cost");
    expect(fixNames("open task nest board", ["TaskNest"])).toBe("open TaskNest board");
    expect(fixNames("show me tasknest", ["TaskNest"])).toBe("show me TaskNest");
  });

  it("leaves other words alone", () => {
    expect(fixNames("show me the board", ["TaskNest"])).toBe("show me the board");
    expect(fixNames("is it metamorphic", [])).toBe("is it metamorphic");
  });
});
