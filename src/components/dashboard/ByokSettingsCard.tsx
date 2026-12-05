"use client";

import { AiProvider } from "@prisma/client";
import { useState, useTransition, type FormEvent } from "react";
import { removeUserApiKey, saveUserApiKey } from "@/app/actions/byok";

interface ByokSettingsCardProps {
  currentProvider: AiProvider | null;
  keyLastFour: string | null;
}

const providers = [
  { value: AiProvider.OPENROUTER, label: "OpenRouter" },
  { value: AiProvider.GEMINI, label: "Google Gemini" },
  { value: AiProvider.OPENAI, label: "OpenAI" },
  { value: AiProvider.DEEPSEEK, label: "DeepSeek" },
];

export default function ByokSettingsCard({
  currentProvider,
  keyLastFour,
}: ByokSettingsCardProps) {
  const [provider, setProvider] = useState(
    currentProvider ?? AiProvider.OPENROUTER,
  );
  const [apiKey, setApiKey] = useState("");
  const [activeKey, setActiveKey] = useState(
    currentProvider && keyLastFour
      ? { provider: currentProvider, keyLastFour }
      : null,
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    if (!apiKey.trim()) {
      setFeedback({ type: "error", message: "Enter an API key." });
      return;
    }

    startTransition(async () => {
      const result = await saveUserApiKey(provider, apiKey);
      if (!result.success) {
        setFeedback({ type: "error", message: result.error });
        return;
      }

      setApiKey("");
      setProvider(result.provider);
      setActiveKey({
        provider: result.provider,
        keyLastFour: result.keyLastFour,
      });
      setFeedback({ type: "success", message: "API key validated and saved." });
    });
  }

  function handleRemove() {
    setFeedback(null);

    startTransition(async () => {
      const result = await removeUserApiKey();
      if (!result.success) {
        setFeedback({ type: "error", message: result.error });
        return;
      }

      setActiveKey(null);
      setApiKey("");
      setFeedback({ type: "success", message: "API key removed." });
    });
  }

  return (
    <section className="rounded-2xl border border-[#00574f]/80 bg-[#00332e]/70 p-6 text-[#A4F002] shadow-lg shadow-black/20 backdrop-blur-md">
      <div className="mb-5">
        <h2 className="text-lg font-bold">AI provider settings</h2>
        <p className="mt-1 text-sm text-[#A4F002]/70">
          Add your own provider key. It is encrypted before it is stored.
        </p>
        <p className="mt-1 text-xs text-[#A4F002]/55">
          Validation sends a minimal test request and may use a small amount of
          your provider quota.
        </p>
      </div>

      {activeKey && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00574f] bg-[#002824] p-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#00574f] bg-[#00332e] px-3 py-1 text-xs font-sans text-[#A4F002]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#A4F002]" />
            Active: {activeKey.provider} ••••{activeKey.keyLastFour}
          </span>
          <button
            type="button"
            onClick={handleRemove}
            disabled={isPending}
            className="rounded-lg border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "Please wait..." : "Remove Key"}
          </button>
        </div>
      )}

      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-1.5">
          <label
            className="block text-xs font-semibold uppercase tracking-wide text-[#A4F002]/80"
            htmlFor="byok-provider"
          >
            Provider
          </label>
          <select
            id="byok-provider"
            value={provider}
            onChange={(event) => {
              const selectedProvider = providers.find(
                (option) => option.value === event.target.value,
              );
              if (selectedProvider) setProvider(selectedProvider.value);
            }}
            disabled={isPending}
            className="w-full rounded-lg border border-[#00574f] bg-[#002824] px-3 py-2.5 text-sm text-[#A4F002] outline-none focus:border-[#A4F002]/70 disabled:opacity-60"
          >
            {providers.map((option) => (
              <option
                className="bg-[#002824]"
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            className="block text-xs font-semibold uppercase tracking-wide text-[#A4F002]/80"
            htmlFor="byok-api-key"
          >
            API key
          </label>
          <input
            id="byok-api-key"
            type="password"
            autoComplete="new-password"
            spellCheck={false}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            disabled={isPending}
            placeholder="Paste your provider API key"
            className="w-full rounded-lg border border-[#00574f] bg-[#002824] px-3 py-2.5 font-sans text-sm text-[#A4F002] outline-none placeholder:text-[#A4F002]/35 focus:border-[#A4F002]/70 disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="inline-flex items-center justify-center rounded-lg bg-[#A4F002] px-4 py-2.5 text-sm font-bold text-[#00403A] transition-colors hover:bg-[#b7ff1f] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending ? "Validating..." : "Validate & Save Key"}
        </button>
      </form>

      {feedback && (
        <p
          aria-live="polite"
          className={`mt-4 text-sm ${
            feedback.type === "success" ? "text-[#A4F002]" : "text-red-300"
          }`}
        >
          {feedback.message}
        </p>
      )}
    </section>
  );
}
