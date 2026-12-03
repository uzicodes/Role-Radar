import "server-only";

import { AiProvider } from "@prisma/client";
import { generateProviderCompletion } from "@/lib/ai-provider";
import { decryptApiKey } from "@/lib/crypto";

export const MAX_CANDIDATE_JOBS = 15;

export interface RadarPreferences {
  targetTitles?: string[];
  keywords?: string[];
  locations?: string[];
  remoteOnly?: boolean;
  radars?: RadarRule[];
}

export interface RadarRule {
  title: string;
  keywords: string[];
  excludeKeywords?: string[];
  locations: string[];
  remoteOnly: boolean;
}

export interface CandidateJob {
  id: string;
  title: string;
  description?: string | null;
  company: string;
  location: string | null;
  salary: string | null;
  experienceRequired: string | null;
  link: string;
  matchScore: number | null;
}

export type MatchedJob<T extends CandidateJob = CandidateJob> = T & {
  aiSummary?: string;
  relevanceScore?: number;
};

export interface UserMatchCredentials {
  id?: string;
  aiProvider: AiProvider | null;
  encryptedApiKey: string | null;
  iv: string | null;
  authTag: string | null;
}

export interface JobMatchResult<T extends CandidateJob = CandidateJob> {
  jobs: MatchedJob<T>[];
  mode: "ai" | "keyword";
  provider?: AiProvider;
  warning?: string;
}

interface RawAiMatchItem {
  id: unknown;
  relevanceScore?: unknown;
  summary?: unknown;
}

export const DEFAULT_RADAR_PREFERENCES: RadarPreferences = {};

function hasCustomPreferences(preferences?: RadarPreferences): boolean {
  if (!preferences) return false;
  return Boolean(
    preferences.remoteOnly ||
      preferences.targetTitles?.length ||
      preferences.keywords?.length ||
      preferences.locations?.length ||
      preferences.radars?.length,
  );
}

function normalizeTerms(terms?: string[]): string[] {
  return (terms ?? [])
    .map((term) => term.trim().toLowerCase())
    .filter(Boolean);
}

function scoreSingleCandidateJob(
  job: CandidateJob,
  preferences: RadarPreferences,
): { matched: boolean; score: number } {
  const titleText = job.title.toLowerCase();
  const searchableText = [
    job.title,
    job.company,
    job.location ?? "",
    job.experienceRequired ?? "",
  ]
    .join(" ")
    .toLowerCase();

  const targetTitles = normalizeTerms(preferences.targetTitles);
  const keywords = normalizeTerms(preferences.keywords);
  const locations = normalizeTerms(preferences.locations);

  if (preferences.remoteOnly) {
    const isRemote = /\bremote\b/i.test(job.location ?? job.title);
    if (!isRemote) {
      return { matched: false, score: 0 };
    }
  }

  if (locations.length > 0) {
    const locationText = (job.location ?? "").toLowerCase();
    const locationMatched = locations.some(
      (loc) => locationText.includes(loc) || /\bremote\b/i.test(locationText),
    );
    if (!locationMatched) {
      return { matched: false, score: 0 };
    }
  }

  let score = job.matchScore ?? 0;
  let hasFilterMatch = targetTitles.length === 0 && keywords.length === 0;

  for (const titleTerm of targetTitles) {
    if (titleText.includes(titleTerm)) {
      score += 30;
      hasFilterMatch = true;
    }
  }

  for (const keyword of keywords) {
    if (searchableText.includes(keyword)) {
      score += 15;
      hasFilterMatch = true;
    }
  }

  return { matched: hasFilterMatch, score };
}

function scoreCandidateJob(
  job: CandidateJob,
  preferences: RadarPreferences,
): { matched: boolean; score: number } {
  if (!preferences.radars?.length) {
    return scoreSingleCandidateJob(job, preferences);
  }

  const matches = preferences.radars
    .map((radar) => {
      const searchableText = `${job.title} ${job.description ?? ""}`.toLowerCase();
      const excluded = normalizeTerms(radar.excludeKeywords).some((term) =>
        searchableText.includes(term),
      );
      return excluded
        ? { matched: false, score: 0 }
        : scoreSingleCandidateJob(job, {
            targetTitles: [radar.title],
            keywords: radar.keywords,
            locations: radar.locations,
            remoteOnly: radar.remoteOnly,
          });
    })
    .filter((match) => match.matched)
    .sort((a, b) => b.score - a.score);

  return matches[0] ?? { matched: false, score: 0 };
}

/**
 * Applies lightweight keyword/location pre-filtering and caps candidate jobs
 * to keep BYOK token usage and latency bounded.
 */
export function selectCandidateJobs<T extends CandidateJob>(
  jobs: T[],
  preferences?: RadarPreferences,
  limit = MAX_CANDIDATE_JOBS,
): T[] {
  if (jobs.length === 0) return [];

  if (!hasCustomPreferences(preferences)) {
    return jobs.slice(0, limit);
  }

  const scored = jobs
    .map((job, index) => ({
      job,
      index,
      ...scoreCandidateJob(job, preferences!),
    }))
    .filter((entry) => entry.matched)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.job);

  if (scored.length === 0 && preferences?.radars?.length) {
    return [];
  }

  // Keep the top general jobs for broad, non-radar preferences.
  return (scored.length > 0 ? scored : jobs).slice(0, limit);
}

function buildPrompts(
  preferences: RadarPreferences,
  candidateJobs: CandidateJob[],
): { systemPrompt: string; userPrompt: string } {
  const hasExplicitPreferences = hasCustomPreferences(preferences);
  const systemPrompt = [
    "You are an expert technical career assistant.",
    hasExplicitPreferences
      ? "Evaluate the candidate jobs against the user's radar preferences."
      : "No narrow radar preferences were specified; evaluate general technical/software career relevance across engineering, full-stack, frontend, backend, mobile, DevOps, QA, data, and AI/ML roles.",
    "Respond ONLY with valid JSON (no markdown fences or commentary) matching:",
    '{"matches":[{"id":"<job id>","relevanceScore":<integer 0-100>,"summary":"<1-2 sentence fit summary>"}]}',
    "Rank matches from highest relevanceScore to lowest. Only include genuinely relevant tech/software roles from the provided list.",
  ].join(" ");

  const compactJobs = candidateJobs.map((job) => ({
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    salary: job.salary,
    experienceRequired: job.experienceRequired,
  }));

  const userPrompt = JSON.stringify({
    preferences: {
      targetTitles: preferences.targetTitles ?? [],
      keywords: preferences.keywords ?? [],
      locations: preferences.locations ?? [],
      remoteOnly: Boolean(preferences.remoteOnly),
      radars: (preferences.radars ?? []).map((radar) => ({
        title: radar.title,
        keywords: radar.keywords,
        excludeKeywords: radar.excludeKeywords,
        locations: radar.locations,
        remoteOnly: radar.remoteOnly,
      })),
    },
    candidateJobs: compactJobs,
  });

  return { systemPrompt, userPrompt };
}

function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  return trimmed;
}

function parseAiMatcherResponse<T extends CandidateJob>(
  rawText: string,
  candidateJobs: T[],
): MatchedJob<T>[] {
  const cleaned = stripMarkdownFences(rawText);
  const parsed: unknown = JSON.parse(cleaned);

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !Array.isArray((parsed as { matches?: unknown }).matches)
  ) {
    throw new Error("AI response JSON did not contain a matches array.");
  }

  const jobsById = new Map(candidateJobs.map((job) => [job.id, job]));
  const seenIds = new Set<string>();
  const matchedJobs: MatchedJob<T>[] = [];

  for (const item of (parsed as { matches: RawAiMatchItem[] }).matches) {
    if (!item || typeof item.id !== "string") continue;
    const job = jobsById.get(item.id);
    if (!job || seenIds.has(item.id)) continue;

    seenIds.add(item.id);
    const rawScore = Number(item.relevanceScore);
    const relevanceScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : undefined;
    const aiSummary =
      typeof item.summary === "string" && item.summary.trim()
        ? item.summary.trim()
        : undefined;

    matchedJobs.push({
      ...job,
      ...(relevanceScore === undefined ? {} : { relevanceScore }),
      ...(aiSummary === undefined ? {} : { aiSummary }),
    });
  }

  matchedJobs.sort(
    (a, b) => (b.relevanceScore ?? 0) - (a.relevanceScore ?? 0),
  );

  return matchedJobs;
}

/**
 * Matches and summarizes candidate jobs for a user using their decrypted BYOK
 * AI provider key, gracefully falling back to standard keyword matching on any error.
 */
export async function matchJobsForUser<T extends CandidateJob>({
  user,
  preferences = DEFAULT_RADAR_PREFERENCES,
  candidateJobs,
}: {
  user: UserMatchCredentials;
  preferences?: RadarPreferences;
  candidateJobs: T[];
}): Promise<JobMatchResult<T>> {
  const cappedCandidates = selectCandidateJobs(
    candidateJobs,
    preferences,
    MAX_CANDIDATE_JOBS,
  );

  if (cappedCandidates.length === 0) {
    return { jobs: [], mode: "keyword" };
  }

  if (
    !user.aiProvider ||
    !user.encryptedApiKey ||
    !user.iv ||
    !user.authTag
  ) {
    return { jobs: cappedCandidates, mode: "keyword" };
  }

  try {
    const apiKey = decryptApiKey({
      encryptedApiKey: user.encryptedApiKey,
      iv: user.iv,
      authTag: user.authTag,
    });

    const { systemPrompt, userPrompt } = buildPrompts(
      preferences,
      cappedCandidates,
    );

    const rawCompletion = await generateProviderCompletion({
      provider: user.aiProvider,
      apiKey,
      systemPrompt,
      userPrompt,
    });

    const matchedJobs = parseAiMatcherResponse(rawCompletion, cappedCandidates);
    if (matchedJobs.length === 0) {
      throw new Error("AI matcher returned zero valid candidate IDs.");
    }

    return {
      jobs: matchedJobs,
      mode: "ai",
      provider: user.aiProvider,
    };
  } catch (error) {
    const reason =
      error instanceof Error ? error.message : "Unknown BYOK matching error";
    console.warn(
      `[AI Matcher] Falling back to keyword matching for user ${user.id ?? "unknown"} (${user.aiProvider}): ${reason}`,
    );

    return {
      jobs: cappedCandidates,
      mode: "keyword",
      warning: reason,
    };
  }
}