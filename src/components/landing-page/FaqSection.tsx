"use client";

import { useId, useState } from "react";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "How does Role-Radar find and filter jobs?",
    answer:
      "Role-Radar runs automated daily scraping pipelines across Greenhouse, Lever, Ashby, Workable, and curated tech career boards. Every discovered role passes through URL and title deduplication before saving to Neon PostgreSQL, so you never see reposted listings twice.",
  },
  {
    question: "Do I need an AI API key to use Role-Radar?",
    answer:
      "No — Role-Radar works out of the box using fast SQL and keyword matching. Adding your own API key simply unlocks semantic AI fit scoring, relevance ranking, and tailored 1–2 sentence digest summaries for every matched role.",
  },
  {
    question:
      "How is my Bring Your Own Key (BYOK) API key stored and protected?",
    answer:
      "Your API key is encrypted server-side with AES-256-GCM before being saved to Neon PostgreSQL. The raw key is never exposed back to the browser and is decrypted strictly in server memory during your scheduled digest run.",
  },
  {
    question: "Which AI providers are supported for BYOK?",
    answer:
      "Role-Radar currently supports OpenRouter, Google Gemini, OpenAI, and DeepSeek. Each key is validated with a lightweight 1-token test ping when you save it in your dashboard.",
  },
  {
    question: "What happens if my API key runs out of credits or fails?",
    answer:
      "If your provider returns an invalid-key, rate-limit, or exhausted-credit error, Role-Radar catches it cleanly and automatically falls back to standard keyword matching for that run so you never miss your daily digest.",
  },
  {
    question: "When are daily job digests sent?",
    answer:
      "Automated pipelines scan career boards throughout the day and dispatch one consolidated digest email of new matches straight to your inbox via Resend.",
  },
  {
    question: "Is Role-Radar free to use?",
    answer:
      "Yes — you can run Role-Radar purely on built-in keyword matching at zero cost, or connect your own free-tier or pay-as-you-go API key from providers like Google Gemini or OpenRouter.",
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const baseId = useId();

  return (
    <section
      id="faq"
      aria-labelledby={`${baseId}-heading`}
      className="relative scroll-mt-24 border-t border-white/10 bg-[#09090B] py-24 text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-gradient-to-b from-[#00403A]/20 to-transparent"
      />

      <div className="relative mx-auto max-w-4xl px-6">
        <div className="mb-12 text-center">
          <span className="inline-flex items-center rounded-full border border-[#55DD4A]/30 bg-[#55DD4A]/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-[#55DD4A]">
            FAQ
          </span>
          <h2
            id={`${baseId}-heading`}
            className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            Frequently Asked Questions
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Everything you need to know about automated job scraping, BYOK AI
            matching, and daily email digests.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            const buttonId = `${baseId}-trigger-${index}`;
            const panelId = `${baseId}-panel-${index}`;

            return (
              <div
                key={item.question}
                className={`rounded-2xl border bg-[#121215] transition-colors duration-200 ${
                  isOpen
                    ? "border-[#55DD4A]/45 shadow-lg shadow-[#55DD4A]/5"
                    : "border-white/10 hover:border-white/20"
                }`}
              >
                <button
                  type="button"
                  id={buttonId}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left focus-visible:rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A]"
                >
                  <span className="text-base font-semibold text-white sm:text-[17px]">
                    {item.question}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                      isOpen
                        ? "rotate-45 border-[#55DD4A]/40 bg-[#55DD4A]/15 text-[#55DD4A]"
                        : "border-white/10 bg-white/5 text-zinc-400"
                    }`}
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 5v14M5 12h14"
                      />
                    </svg>
                  </span>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="border-t border-white/5 px-6 pb-5 pt-4 text-sm leading-relaxed text-zinc-400 sm:text-[15px]">
                      {item.answer}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
