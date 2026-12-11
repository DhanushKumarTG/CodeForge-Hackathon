import { ChatMessage, PresenterLlm } from './presenter';

export function presenterConfigured(env: { OPENROUTER_API_KEY: string; OPENROUTER_MODEL: string }): boolean {
  return Boolean(env.OPENROUTER_API_KEY?.trim() && env.OPENROUTER_MODEL?.trim());
}

export function createPresenterLlm(opts: { apiKey: string; model: string; fetchImpl?: typeof fetch }): PresenterLlm {
  const key = opts.apiKey.trim();
  const modelId = opts.model.trim();
  const fetchImpl = opts.fetchImpl ?? fetch;
  return async ({ messages, tools, signal }) => {
    const response = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'X-Title': 'MetaMate Presenter',
      },
      body: JSON.stringify({
        model: modelId,
        messages,
        tools,
        tool_choice: 'auto',
        parallel_tool_calls: false,
        temperature: 0.3,
        max_tokens: 500,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      message?: string;
      choices?: { message: ChatMessage }[];
    };
    if (!response.ok) {
      const apiMsg = body.error?.message || body.message || '';
      throw new Error(`OpenRouter HTTP ${response.status}. ${apiMsg}`.trim());
    }
    const message = body.choices?.[0]?.message;
    if (!message) throw new Error('OpenRouter returned no assistant message.');
    return { message };
  };
}
