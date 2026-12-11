import assert from "node:assert/strict";
import { test } from "node:test";
import { initializeLogger, llm } from "@livekit/agents";
import { createLlm, NEMOTRON_MODEL } from "./index.ts";

initializeLogger({ pretty: false, level: "error" });

test("the language model explains a missing key", () => {
  delete process.env["NVIDIA_API_KEY"];
  assert.throws(() => createLlm(), /NVIDIA_API_KEY is not set/);
});

test("every Nemotron request goes to NVIDIA with thinking off", async () => {
  process.env["NVIDIA_API_KEY"] = "test-key";
  const realFetch = globalThis.fetch;
  let url = "";
  let body: Record<string, unknown> = {};
  globalThis.fetch = async (input, init) => {
    url = String(input instanceof Request ? input.url : input);
    body = JSON.parse(String(init?.body));
    const chunk = { id: "1", object: "chat.completion.chunk", created: 0, model: NEMOTRON_MODEL, choices: [{ index: 0, delta: { role: "assistant", content: "Hi" }, finish_reason: "stop" }] };
    return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
  };
  try {
    const ctx = llm.ChatContext.empty();
    ctx.addMessage({ role: "user", content: "Hello" });
    let reply = "";
    for await (const c of createLlm().chat({ chatCtx: ctx })) reply += c.delta?.content ?? "";
    assert.equal(url, "https://integrate.api.nvidia.com/v1/chat/completions");
    assert.equal(body["model"], NEMOTRON_MODEL);
    assert.deepEqual(body["chat_template_kwargs"], { enable_thinking: false });
    assert.equal(reply, "Hi");
  } finally {
    globalThis.fetch = realFetch;
  }
});
