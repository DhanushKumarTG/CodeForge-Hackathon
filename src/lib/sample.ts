// Fictional TaskNest scenario from the team's demo story. Every figure here is sample data.

export type Opportunity = {
  id: string;
  account: string;
  amount: number | null;
  currency: string;
  stage: "open" | "won" | "lost" | "closed";
};

export type RequirementGroup = { name: string; opportunityIds: string[] };

export const OPPORTUNITIES: Opportunity[] = [
  { id: "O-101", account: "Acme Dispatch", amount: 300000, currency: "INR", stage: "open" },
  { id: "O-102", account: "Northstar Ops", amount: 200000, currency: "INR", stage: "open" },
  { id: "O-103", account: "Kite Logistics", amount: null, currency: "INR", stage: "open" },
];

export const GROUPS: RequirementGroup[] = [
  { name: "Approval before task completion", opportunityIds: ["O-101", "O-102"] },
  { name: "ERP integration", opportunityIds: ["O-101", "O-103"] },
];

export type Tally = { totals: Record<string, number>; deals: number; missing: number };

/** Pipeline linked to requirements: each open opportunity counts once per group and once overall, per currency. */
export function distinctPipeline(groups: RequirementGroup[], opportunities: Opportunity[]) {
  const open = new Map(opportunities.filter((o) => o.stage === "open").map((o) => [o.id, o]));

  function tally(ids: string[]): Tally {
    const result: Tally = { totals: {}, deals: 0, missing: 0 };
    for (const id of new Set(ids)) {
      const o = open.get(id);
      if (!o) continue;
      result.deals += 1;
      if (o.amount === null) result.missing += 1;
      else result.totals[o.currency] = (result.totals[o.currency] ?? 0) + o.amount;
    }
    return result;
  }

  return {
    groups: groups.map((g) => ({ name: g.name, ...tally(g.opportunityIds) })),
    overall: tally(groups.flatMap((g) => g.opportunityIds)),
  };
}

export function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
