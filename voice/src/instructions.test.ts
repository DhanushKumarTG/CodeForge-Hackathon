import assert from "node:assert/strict";
import { test } from "node:test";
import { instructionsFor } from "./instructions.ts";

test("the prompt carries the product's features, workflows and words", () => {
  const prompt = instructionsFor(JSON.stringify({
    product: "TaskNest",
    features: [{ name: "Approvals", purpose: "Sign off tasks" }],
    workflows: [{ name: "Create a task", steps: ["Open board", "Add task"] }],
    vocabulary: [{ use: "workspace", avoid: "tenant" }],
    avoid: ["the old pricing page"],
  }));
  assert.match(prompt, /live product demo of TaskNest/);
  assert.match(prompt, /say so in your first sentence/);
  assert.match(prompt, /- Approvals: Sign off tasks/);
  assert.match(prompt, /- Create a task: Open board → Add task/);
  assert.match(prompt, /say "workspace", not "tenant"/);
  assert.match(prompt, /- the old pricing page/);
  assert.doesNotMatch(prompt, /has not learned/);
});

test("missing or broken metadata still gives a safe prompt", () => {
  for (const metadata of [undefined, "", "not json", "null"]) {
    const prompt = instructionsFor(metadata);
    assert.match(prompt, /demo of the product/);
    assert.match(prompt, /has not learned this product yet/);
  }
});
