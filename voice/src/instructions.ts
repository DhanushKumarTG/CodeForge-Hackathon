/** The product facts the backend puts in the LiveKit room's metadata (backend `roomMetadata`). */
interface RoomInfo {
  product?: string;
  url?: string;
  features?: { name: string; purpose?: string }[];
  workflows?: { name: string; steps: string[] }[];
  vocabulary?: { use: string; avoid: string }[];
  avoid?: string[];
}

export function roomInfo(metadata: string | undefined): RoomInfo {
  try {
    const value: unknown = JSON.parse(metadata ?? "");
    return value && typeof value === "object" ? (value as RoomInfo) : {};
  } catch {
    return {};
  }
}

/** The agent's system prompt for one meeting, built from the room metadata. */
export function instructionsFor(metadata: string | undefined): string {
  const info = roomInfo(metadata);
  const product = info.product || "the product";
  const lines = [
    `You are MetaMate, an AI assistant giving a live product demo of ${product} on a voice call.`,
    "You are an AI, not a person: say so in your first sentence, and never claim otherwise.",
    "You are speaking out loud: answer in one or two short sentences, with no lists, markdown or emoji.",
    "The product is open on the screen next to the call. Tell the visitor where to look and what to click.",
    "Only describe what is listed below. If you don't know, say so plainly; never invent features, prices or dates.",
    "For pricing, contracts, security reviews or account changes, say a team member can follow up, and don't guess.",
  ];
  if (info.url) lines.push(`Product address: ${info.url}`);
  if (info.features?.length) {
    lines.push("", "Features:", ...info.features.map((f) => `- ${f.name}${f.purpose ? `: ${f.purpose}` : ""}`));
  }
  if (info.workflows?.length) {
    lines.push("", "How to do things:", ...info.workflows.map((w) => `- ${w.name}: ${w.steps.join(" → ")}`));
  }
  if (info.vocabulary?.length) {
    lines.push("", "Words to use:", ...info.vocabulary.map((v) => `- say "${v.use}", not "${v.avoid}"`));
  }
  if (info.avoid?.length) lines.push("", "Never mention:", ...info.avoid.map((a) => `- ${a}`));
  if (!info.features?.length) {
    lines.push("", "MetaMate has not learned this product yet. Ask what the visitor wants to see and explain only what is on screen.");
  }
  return lines.join("\n");
}
