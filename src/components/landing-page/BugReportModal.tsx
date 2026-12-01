"use client";

import { useUser } from "@clerk/nextjs";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
  useTransition,
  type ButtonHTMLAttributes,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  submitBugReport,
  type BugCategory,
} from "@/app/actions/bug-report";

const CATEGORIES: BugCategory[] = [
  "UI / Visual",
  "Scraper / Jobs",
  "AI Matching / BYOK",
  "Email Digest",
  "Other",
];

interface BugReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BugReportModalContextValue {
  openModal: () => void;
}

const BugReportModalContext = createContext<BugReportModalContextValue | null>(
  null,
);

export function BugReportModal({ isOpen, onClose }: BugReportModalProps) {
  const { user } = useUser();
  const signedInEmail = user?.primaryEmailAddress?.emailAddress ?? "";

  const headingId = useId();
  const titleInputId = useId();
  const categorySelectId = useId();
  const descriptionInputId = useId();
  const emailInputId = useId();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<BugCategory>("UI / Visual");
  const [description, setDescription] = useState("");
  const [reporterEmail, setReporterEmail] = useState<string | null>(null);
  const [website, setWebsite] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isPending, startTransition] = useTransition();

  const effectiveEmail = reporterEmail ?? signedInEmail;

  const handleClose = useCallback(() => {
    if (isPending) return;
    setTitle("");
    setCategory("UI / Visual");
    setDescription("");
    setReporterEmail(null);
    setWebsite("");
    setErrorMessage(null);
    setIsSubmitted(false);
    onClose();
  }, [isPending, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        handleClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, handleClose]);

  if (!isOpen) {
    return null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 3) {
      setErrorMessage("Please enter a bug title (at least 3 characters).");
      return;
    }

    if (trimmedDescription.length < 10) {
      setErrorMessage(
        "Please describe the issue or steps to reproduce (at least 10 characters).",
      );
      return;
    }

    const pageUrl =
      typeof window !== "undefined" ? window.location.href : undefined;

    startTransition(async () => {
      const result = await submitBugReport({
        title: trimmedTitle,
        category,
        description: trimmedDescription,
        reporterEmail: effectiveEmail.trim() || undefined,
        pageUrl,
        website,
      });

      if (!result.success) {
        setErrorMessage(result.error);
        return;
      }

      setIsSubmitted(true);
    });
  }

  return (
    <div
      aria-labelledby={headingId}
      aria-modal="true"
      role="dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-white/10 bg-[#121215] p-6 text-[#F3EDE4] shadow-2xl shadow-black/70">
        <button
          type="button"
          onClick={handleClose}
          disabled={isPending}
          aria-label="Close bug report modal"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>

        {isSubmitted ? (
          <div className="py-4 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#55DD4A]/40 bg-[#55DD4A]/15 text-[#55DD4A]">
              <svg
                aria-hidden="true"
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h2 id={headingId} className="text-xl font-bold text-white">
              Bug report sent
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-zinc-400">
              Thanks for helping improve RoleRadar. We&apos;ve received your
              report and will look into it shortly.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={handleClose}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-[#55DD4A] px-5 text-sm font-bold text-[#090a0f] transition-colors hover:bg-[#69e85f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A]"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-5 pr-8">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#55DD4A]/30 bg-[#55DD4A]/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#55DD4A]">
                Feedback
              </span>
              <h2
                id={headingId}
                className="mt-2 text-xl font-bold tracking-tight text-white"
              >
                Report a Bug
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Spotted a broken scraper, visual glitch, or digest issue? Let us
                know.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200"
              >
                <svg
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                  />
                </svg>
                <span>{errorMessage}</span>
              </div>
            )}

            <form className="space-y-4" onSubmit={handleSubmit}>
              {/* Honeypot field hidden from real users */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-[9999px] opacity-0"
              >
                <label htmlFor="bug-report-website">Website</label>
                <input
                  id="bug-report-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={titleInputId}
                  className="block text-xs font-semibold uppercase tracking-wide text-zinc-300"
                >
                  Bug Title <span className="text-red-400">*</span>
                </label>
                <input
                  id={titleInputId}
                  type="text"
                  required
                  minLength={3}
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  disabled={isPending}
                  placeholder="Scraper missed remote roles"
                  className="w-full rounded-lg border border-white/10 bg-[#1a1a1f] px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-[#55DD4A] disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={categorySelectId}
                  className="block text-xs font-semibold uppercase tracking-wide text-zinc-300"
                >
                  Category
                </label>
                <select
                  id={categorySelectId}
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as BugCategory)
                  }
                  disabled={isPending}
                  className="w-full rounded-lg border border-white/10 bg-[#1a1a1f] px-3.5 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#55DD4A] disabled:opacity-60"
                >
                  {CATEGORIES.map((item) => (
                    <option key={item} value={item} className="bg-[#1a1a1f]">
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={descriptionInputId}
                  className="block text-xs font-semibold uppercase tracking-wide text-zinc-300"
                >
                  Description / Steps to Reproduce{" "}
                  <span className="text-red-400">*</span>
                </label>
                <textarea
                  id={descriptionInputId}
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  disabled={isPending}
                  placeholder="What happened, what you expected, and how we can reproduce it..."
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#1a1a1f] px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-[#55DD4A] disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={emailInputId}
                  className="block text-xs font-semibold uppercase tracking-wide text-zinc-300"
                >
                  Your Email{" "}
                  <span className="font-normal normal-case text-zinc-500">
                    (optional, for follow-up)
                  </span>
                </label>
                <input
                  id={emailInputId}
                  type="email"
                  value={effectiveEmail}
                  onChange={(event) => setReporterEmail(event.target.value)}
                  disabled={isPending}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-white/10 bg-[#1a1a1f] px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-zinc-500 focus:border-[#55DD4A] disabled:opacity-60"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isPending}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-white/10 px-4 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#55DD4A] px-5 text-sm font-bold text-[#090a0f] transition-colors hover:bg-[#69e85f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isPending && (
                    <svg
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      />
                    </svg>
                  )}
                  <span>{isPending ? "Submitting..." : "Submit Report"}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export function BugReportModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openModal = useCallback(() => {
    setIsOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <BugReportModalContext.Provider value={{ openModal }}>
      {children}
      <BugReportModal isOpen={isOpen} onClose={closeModal} />
    </BugReportModalContext.Provider>
  );
}

export function BugReportTrigger({
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const context = useContext(BugReportModalContext);

  return (
    <button
      type="button"
      onClick={(event) => {
        onClick?.(event);
        context?.openModal();
      }}
      {...props}
    >
      {children}
    </button>
  );
}

export default BugReportModal;
