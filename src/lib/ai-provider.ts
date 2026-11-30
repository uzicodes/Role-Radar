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

const VALIDATION_TIMEOUT_MS = 15_000;

export class ProviderKeyValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderKeyValidationError";
  }
}

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === "string" && PROVIDERS.some((provider) => provider === value);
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

function providerError(
  provider: AiProvider,
  status: number,
  body: unknown,
): ProviderKeyValidationError {
  const label = PROVIDER_LABELS[provider];
  const details = getErrorDetails(body);

  if (
    status === 402 ||
    /insufficient[_ ]quota|insufficient balance|billing disabled|no available credits|quota exceeded|exceeded.{0,30}quota|out of.{0,20}(credit|balance)/.test(
      details,
    )
  ) {
    return new ProviderKeyValidationError(
      `${label} reports that this key has no available quota or balance.`,
    );
  }

  if (status === 401 || status === 400) {
    return new ProviderKeyValidationError(
      `The ${label} API key was rejected. Check the key and try again.`,
    );
  }

  if (status === 403) {
    return new ProviderKeyValidationError(
      `This ${label} API key does not have permission to make requests.`,
    );
  }

  if (status === 429) {
    return new ProviderKeyValidationError(
      `${label} rate-limited the validation request. Wait a moment and try again.`,
    );
  }

  return new ProviderKeyValidationError(
    `${label} could not complete the validation request (HTTP ${status}).`,
  );
}

async function sendValidationRequest(
  provider: AiProvider,
  url: string,
  body: unknown,
  headers: Record<string, string>,
): Promise<void> {
  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(VALIDATION_TIMEOUT_MS),
    });
  } catch (error) {
    const message =
      error instanceof Error && error.name === "TimeoutError"
        ? "The validation request timed out."
        : "Could not reach the provider to validate this key.";
    throw new ProviderKeyValidationError(message);
  }

  const payload = await readJson(response);
  if (!response.ok) {
    throw providerError(provider, response.status, payload);
  }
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

  const message = [{ role: "user", content: "Reply with OK." }];

  switch (provider) {
    case AiProvider.OPENROUTER:
      await sendValidationRequest(
        provider,
        "https://openrouter.ai/api/v1/chat/completions",
        {
          model: "openai/gpt-4o-mini",
          messages: message,
          max_tokens: 1,
          stream: false,
        },
        { Authorization: `Bearer ${apiKey}` },
      );
      return;
    case AiProvider.GEMINI:
      await sendValidationRequest(
        provider,
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          contents: [{ parts: [{ text: "Reply with OK." }] }],
          generationConfig: { maxOutputTokens: 1, temperature: 0 },
        },
        { "x-goog-api-key": apiKey },
      );
      return;
    case AiProvider.OPENAI:
      await sendValidationRequest(
        provider,
        "https://api.openai.com/v1/chat/completions",
        {
          model: "gpt-4o-mini",
          messages: message,
          max_completion_tokens: 1,
          stream: false,
        },
        { Authorization: `Bearer ${apiKey}` },
      );
      return;
    case AiProvider.DEEPSEEK:
      await sendValidationRequest(
        provider,
        "https://api.deepseek.com/chat/completions",
        {
          model: "deepseek-chat",
          messages: message,
          max_tokens: 1,
          stream: false,
        },
        { Authorization: `Bearer ${apiKey}` },
      );
      return;
  }
}
