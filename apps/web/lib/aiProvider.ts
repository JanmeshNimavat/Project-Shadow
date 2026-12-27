/**
 * Server-side LLM provider configuration.
 * Supports NVIDIA NIM by default, plus any OpenAI-compatible provider via env vars:
 *   AI_BASE_URL, AI_API_KEY, AI_MODEL
 */
const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'meta/llama-3.1-70b-instruct';

export type ResolvedAiConfig = {
  endpoint: string;
  apiKey: string;
  model: string;
  providerLabel: string;
};

function sanitizeBaseUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    const isLocalDev =
      process.env.NODE_ENV !== 'production' &&
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    if (u.protocol !== 'https:' && !isLocalDev) return null;
    if (u.username || u.password) return null;
    return u.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function resolveAiConfig(): ResolvedAiConfig | null {
  const apiKey =
    process.env.AI_API_KEY ||
    process.env.NVIDIA_API_KEY ||
    process.env.NVIDIA_NIM_API_KEY;
  if (!apiKey) return null;

  const rawBase = process.env.AI_BASE_URL || DEFAULT_BASE_URL;
  const baseUrl = sanitizeBaseUrl(rawBase);
  if (!baseUrl) return null;

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;
  const model = process.env.AI_MODEL || process.env.NVIDIA_MODEL || DEFAULT_MODEL;

  let providerLabel = 'custom-openai';
  if (baseUrl.includes('nvidia.com')) providerLabel = 'nvidia-nim';
  else if (baseUrl.includes('groq.com')) providerLabel = 'groq';
  else if (baseUrl.includes('openrouter.ai')) providerLabel = 'openrouter';
  else if (baseUrl.includes('googleapis.com')) providerLabel = 'gemini';

  return { endpoint, apiKey, model, providerLabel };
}
