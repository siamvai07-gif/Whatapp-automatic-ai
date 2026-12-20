import type { AiProviderRow } from './types.js';
import { logErr } from './db.js';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Unified AI reply engine — Gemini, OpenAI and DeepSeek.
 */
export async function generateAiReply(
  provider: AiProviderRow,
  systemPrompt: string,
  history: ChatTurn[]
): Promise<string | null> {
  try {
    if (provider.provider === 'gemini') return await callGemini(provider, systemPrompt, history);
    return await callOpenAiCompatible(provider, systemPrompt, history);
  } catch (e) {
    logErr('AI call failed', provider.provider, e instanceof Error ? e.message : e);
    return null;
  }
}

async function callGemini(provider: AiProviderRow, systemPrompt: string, history: ChatTurn[]): Promise<string | null> {
  const base = provider.base_url || 'https://generativelanguage.googleapis.com/v1beta';
  const url = `${base}/models/${provider.model}:generateContent?key=${provider.api_key}`;
  const contents = history.map((h) => ({
    role: h.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: h.content }],
  }));
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: Number(provider.temperature),
        maxOutputTokens: provider.max_tokens,
      },
    }),
  });
  if (!res.ok) {
    logErr('gemini http', res.status, (await res.text()).slice(0, 200));
    return null;
  }
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  return text.trim() || null;
}

async function callOpenAiCompatible(provider: AiProviderRow, systemPrompt: string, history: ChatTurn[]): Promise<string | null> {
  const base =
    provider.base_url ||
    (provider.provider === 'deepseek' ? 'https://api.deepseek.com' : 'https://api.openai.com/v1');
  const url = `${base.replace(/\/$/, '')}/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${provider.api_key}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [{ role: 'system', content: systemPrompt }, ...history],
      temperature: Number(provider.temperature),
      max_tokens: provider.max_tokens,
    }),
  });
  if (!res.ok) {
    logErr(provider.provider, 'http', res.status, (await res.text()).slice(0, 200));
    return null;
  }
  const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = json.choices?.[0]?.message?.content ?? '';
  return text.trim() || null;
}
