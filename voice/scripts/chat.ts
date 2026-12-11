// Usage: npm run chat -- What does TaskNest do?   Streams Nemotron's reply and times it, as a call would.
import { initializeLogger, llm } from "@livekit/agents";
import { createLlm } from "../src/index.ts";

initializeLogger({ pretty: true, level: "warn" });
const question = process.argv.slice(2).join(" ") || "Hi, can you show me how approvals work?";

const model = createLlm();
model.on("error", ({ error, recoverable }) => {
  console.error(`NVIDIA error: ${error.message}${recoverable ? " (retrying)" : ""}`);
  if (!recoverable) process.exit(1);
});
const ctx = llm.ChatContext.empty();
ctx.addMessage({
  role: "system",
  content:
    "You are MetaMate, an AI assistant giving a live product demo of TaskNest, a task app, on a voice call. " +
    "Answer in one or two short spoken sentences, with no lists or markdown.",
});
ctx.addMessage({ role: "user", content: question });

const started = performance.now();
let first = 0;
let reply = "";
for await (const chunk of model.chat({ chatCtx: ctx })) {
  const text = chunk.delta?.content;
  if (!text) continue;
  first ||= performance.now();
  reply += text;
  process.stdout.write(text);
}
const ms = (t: number) => `${Math.round(t - started)} ms`;
console.log(`\n\nFirst words after ${first ? ms(first) : "—"}, whole reply after ${ms(performance.now())}`);
if (/<think>/i.test(reply)) console.log("Warning: the reply contains reasoning text; thinking is not off.");
await model.aclose();
