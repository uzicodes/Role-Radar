import { AiProvider } from "@prisma/client";

const PROVIDERS = [
  AiProvider.OPENROUTER,
  AiProvider.GEMINI,
  AiProvider.OPENAI,
  AiProvider.DEEPSEEK,
] as const;

const PROVIDER_LABELS: Record<AiProvider, string> = {
  [AiProvider.OPENROUTER]: "OpenRouter",
  [AiProvider.GEMINI]: "Google Gemini",
  [AiProvider.OPENAI]: "OpenAI",
  [AiProvider.DEEPSEEK]: "DeepSeek",
};

interface OpenAiCompatibleConfig {
  url: string;
  model: string;
  maxTokensKey: "max_tokens" | "max_completion_tokens";
}

const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "openrouter/free";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

const OPENAI_COMPATIBLE_PROVIDERS: Record<
  Exclude<AiProvider, "GEMINI">,
  OpenAiCompatibleConfig
> = {
  [AiProvider.OPENROUTER]: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    model: OPENROUTER_MODEL,
    maxTokensKey: "max_tokens",
  },
  [AiProvider.OPENAI]: {
    url: "https://api.openai.com/v1/chat/completions",
    model: OPENAI_MODEL,
    maxTokensKey: "max_completion_tokens",
  },
  [AiProvider.DEEPSEEK]: {
    url: "https://api.deepseek.com/chat/completions",
    model: DEEPSEEK_MODEL,
    maxTokensKey: "max_tokens",
  },
};

const GEMINI_GENERATE_URL =
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`;

const VALIDATION_TIMEOUT_MS = 15_000;
const COMPLETION_TIMEOUT_MS = 25_000;

export class ProviderKeyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderKeyValidationError";
  }
}

export class ProviderRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderRequestError";
  }
}

export interface GenerateProviderCompletionOptions {
  provider: AiProvider;
  apiKey: string;
  systemPrompt?: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === "string" && PROVIDERS.some((provider) => provider === value);
}

export function getProviderLabel(provider: AiProvider): string {
  return PROVIDER_LABELS[provider];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function getErrorDetails(body: unknown): string {
  if (!isRecord(body) || !isRecord(body.error)) {
    return "";
  }

  return Object.values(body.error)
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
}

function formatProviderErrorMessage(
  provider: AiProvider,
  status: number,
  body: unknown,
): string {
  const label = PROVIDER_LABELS[provider];
  const details = getErrorDetails(body);

  if (status === 401 || status === 403 || status === 429) {
    return "Invalid API key or insufficient quota";
  }

  if (status === 404) {
    return "Configured model unavailable for this provider";
  }

  if (
    status === 402 ||
    /insufficient[_ ]quota|insufficient balance|billing disabled|no available credits|quota exceeded|exceeded.{0,30}quota|out of.{0,20}(credit|balance)/.test(
      details,
    )
  ) {
    return `${label} reports that this key has no available quota or balance.`;
  }

  if (status === 401 || status === 400) {
    return `The ${label} API key was rejected. Check the key and try again.`;
  }

  if (status === 403) {
    return `This ${label} API key does not have permission to make requests.`;
  }

  if (status === 429) {
    return `${label} rate-limited the request. Wait a moment and try again.`;
  }

  return `${label} could not complete the request (HTTP ${status}).`;
}

async function postProviderJson(
  provider: AiProvider,
  url: string,
  body: unknown,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<unknown> {
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "TimeoutError"
        ? `The ${PROVIDER_LABELS[provider]} request timed out.`
        : `Could not reach ${PROVIDER_LABELS[provider]}.`;
    throw new ProviderRequestError(message);
  }

  const payload = await readJson(response);
  if (!response.ok) {
    throw new ProviderRequestError(
      formatProviderErrorMessage(provider, response.status, payload),
    );
  }

  return payload;
}

function buildProviderRequest(options: {
  provider: AiProvider;
  apiKey: string;
  systemPrompt?: string;
  userPrompt: string;
  maxTokens: number;
  temperature: number;
  jsonMode?: boolean;
}): { url: string; body: unknown; headers: Record<string, string> } {
  const {
    provider,
    apiKey,
    systemPrompt,
    userPrompt,
    maxTokens,
    temperature,
    jsonMode = false,
  } = options;

  if (provider === AiProvider.GEMINI) {
    return {
      url: GEMINI_GENERATE_URL,
      headers: { "x-goog-api-key": apiKey },
      body: {
        ...(systemPrompt
          ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
          : {}),
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          maxOutputTokens: maxTokens,
          temperature,
          ...(jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      },
    };
  }

  const config = OPENAI_COMPATIBLE_PROVIDERS[provider];
  const messages = [
    ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
    { role: "user", content: userPrompt },
  ];

  return {
    url: config.url,
    headers: { Authorization: `Bearer ${apiKey}` },
    body: {
      model: config.model,
      messages,
      [config.maxTokensKey]: maxTokens,
      temperature,
      stream: false,
    },
  };
}

function extractOpenAiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.choices)) {
    return "";
  }

  const firstChoice = payload.choices[0];
  if (!isRecord(firstChoice) || !isRecord(firstChoice.message)) {
    return "";
  }

  const content = firstChoice.message.content;
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();
  }

  return "";
}

function extractGeminiText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.candidates)) {
    return "";
  }

  const firstCandidate = payload.candidates[0];
  if (!isRecord(firstCandidate) || !isRecord(firstCandidate.content)) {
    return "";
  }

  const parts = firstCandidate.content.parts;
  if (!Array.isArray(parts)) {
    return "";
  }

  return parts
    .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim();
}

export async function validateProviderKey(
  provider: AiProvider,
  rawKey: string,
): Promise<void> {
  if (!isAiProvider(provider)) {
    throw new ProviderKeyValidationError("Select a supported AI provider.");
  }

  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!apiKey) {
    throw new ProviderKeyValidationError("Enter an API key.");
  }

  const request = buildProviderRequest({
    provider,
    apiKey,
    userPrompt: "Reply with OK.",
    maxTokens: 1,
    temperature: 0,
  });

  try {
    await postProviderJson(
      provider,
      request.url,
      request.body,
      request.headers,
      VALIDATION_TIMEOUT_MS,
    );
  } catch (error) {
    if (error instanceof ProviderRequestError) {
      throw new ProviderKeyValidationError(error.message);
    }
    throw error;
  }
}

/**
 * Executes a text completion request using the user's configured BYOK AI provider.
 */
export async function generateProviderCompletion(
  options: GenerateProviderCompletionOptions,
): Promise<string> {
  const {
    provider,
    apiKey: rawKey,
    systemPrompt,
    userPrompt,
    maxTokens = 1400,
    temperature = 0.2,
    timeoutMs = COMPLETION_TIMEOUT_MS,
  } = options;

  if (!isAiProvider(provider)) {
    throw new ProviderRequestError("Unsupported AI provider.");
  }

  const apiKey = typeof rawKey === "string" ? rawKey.trim() : "";
  if (!apiKey) {
    throw new ProviderRequestError("Missing API key.");
  }

  const request = buildProviderRequest({
    provider,
    apiKey,
    systemPrompt,
    userPrompt,
    maxTokens,
    temperature,
    jsonMode: true,
  });

  const payload = await postProviderJson(
    provider,
    request.url,
    request.body,
    request.headers,
    timeoutMs,
  );

  const text =
    provider === AiProvider.GEMINI
      ? extractGeminiText(payload)
      : extractOpenAiText(payload);

  if (!text) {
    throw new ProviderRequestError(
      `${PROVIDER_LABELS[provider]} returned an empty response.`,
    );
  }

  return text;
}