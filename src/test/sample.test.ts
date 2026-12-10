import { describe, expect, it } from "vitest";

import { GROUPS, OPPORTUNITIES, distinctPipeline, type Opportunity } from "@/lib/sample";

describe("Distinct pipeline", () => {
  const { groups, overall } = distinctPipeline(GROUPS, OPPORTUNITIES);

  it("totals each requirement group once per deal", () => {
    expect(groups[0]?.totals["INR"]).toBe(500000);
    expect(groups[1]?.totals["INR"]).toBe(300000);
  });

  it("counts a deal shared by two groups once overall: 5,00,000, not 8,00,000", () => {
    expect(overall.totals["INR"]).toBe(500000);
    expect(overall.deals).toBe(3);
  });

  it("counts an unknown amount as missing, not as zero", () => {
    expect(groups[1]?.missing).toBe(1);
    expect(overall.missing).toBe(1);
  });

  it("keeps currencies apart and leaves closed deals out", () => {
    const opps: Opportunity[] = [
      ...OPPORTUNITIES,
      { id: "O-200", account: "Globex", amount: 5000, currency: "USD", stage: "open" },
      { id: "O-201", account: "Initech", amount: 900000, currency: "INR", stage: "won" },
    ];
    const r = distinctPipeline(
      [{ name: "Approvals", opportunityIds: ["O-101", "O-200", "O-201"] }],
      opps,
    );
    expect(r.overall.totals).toEqual({ INR: 300000, USD: 5000 });
  });
});
