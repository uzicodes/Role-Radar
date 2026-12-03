"use server";

import {
  matchJobsForUser,
  selectCandidateJobs,
  type RadarPreferences,
} from "@/lib/ai-matcher";
import { revalidatePath } from "next/cache";
import { syncCurrentUser } from "@/lib/currentUser";
import { prisma } from "@/lib/prisma";
import { getResendFromAddress, resend } from "@/lib/resend";

const MAX_RADAR_TITLE_LENGTH = 120;
const MAX_RADAR_TERMS = 20;
const MAX_RADAR_TERM_LENGTH = 80;
const TEST_DIGEST_COOLDOWN_MS = 10 * 60 * 1000;

interface RadarData {
  title: string;
  keywords: string[];
  excludeKeywords: string[];
  locations: string[];
  remoteOnly: boolean;
}

function normalizeTerms(value: unknown): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > MAX_RADAR_TERMS ||
    value.some((term) => typeof term !== "string")
  ) {
    return null;
  }

  const terms = value
    .map((term: string) => term.trim())
    .filter(Boolean);

  if (terms.some((term) => term.length > MAX_RADAR_TERM_LENGTH)) {
    return null;
  }

  return [...new Map(terms.map((term) => [term.toLowerCase(), term])).values()];
}

function normalizeRadarData(value: unknown): RadarData | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const data = value as Record<string, unknown>;
  if (
    typeof data.title !== "string" ||
    !data.title.trim() ||
    data.title.trim().length > MAX_RADAR_TITLE_LENGTH ||
    typeof data.remoteOnly !== "boolean"
  ) {
    return null;
  }

  const keywords = normalizeTerms(data.keywords);
  const excludeKeywords = normalizeTerms(data.excludeKeywords ?? []);
  const locations = normalizeTerms(data.locations);
  if (!keywords || !excludeKeywords || !locations) return null;

  return {
    title: data.title.trim(),
    keywords,
    excludeKeywords,
    locations,
    remoteOnly: data.remoteOnly,
  };
}

async function getSignedInUser() {
  try {
    const user = await syncCurrentUser();
    return user
      ? { user }
      : { error: "Sign in before managing your radars." };
  } catch (error) {
    console.error("[Radars] Unable to load the signed-in user:", error);
    return { error: "Unable to load your account." };
  }
}

export async function createRadar(
  rawTitle: unknown,
  rawKeywords: unknown,
  rawLocations: unknown,
  rawRemoteOnly: unknown,
  rawExcludeKeywords: unknown = [],
): Promise<
  | { success: true }
  | { success: false; error: string }
> {
  const data = normalizeRadarData({
    title: rawTitle,
    keywords: rawKeywords,
    excludeKeywords: rawExcludeKeywords,
    locations: rawLocations,
    remoteOnly: rawRemoteOnly,
  });
  if (!data) {
    return {
      success: false,
      error: "Enter a valid title, choose remote-only status, and use up to 20 terms per filter (80 characters each).",
    };
  }

  const auth = await getSignedInUser();
  if (!auth.user) return { success: false, error: auth.error };

  try {
    await prisma.radar.create({
      data: {
        userId: auth.user.id,
        ...data,
      },
    });
  } catch (error) {
    console.error("[Radars] Unable to create radar:", error);
    return { success: false, error: "Unable to create this radar." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateRadar(
  radarId: unknown,
  rawData: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  if (typeof radarId !== "string" || !radarId.trim()) {
    return { success: false, error: "Select a valid radar." };
  }

  const data = normalizeRadarData(rawData);
  if (!data) {
    return {
      success: false,
      error: "Enter a valid title, choose remote-only status, and use up to 20 terms per filter (80 characters each).",
    };
  }

  const auth = await getSignedInUser();
  if (!auth.user) return { success: false, error: auth.error };

  try {
    const updated = await prisma.radar.updateMany({
      where: { id: radarId, userId: auth.user.id },
      data,
    });
    if (updated.count !== 1) {
      return { success: false, error: "Radar not found." };
    }
  } catch (error) {
    console.error("[Radars] Unable to update radar:", error);
    return { success: false, error: "Unable to update this radar." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}

export async function getRadarPreviewCount(
  rawFilters: unknown,
): Promise<
  | { success: true; count: number }
  | { success: false; error: string }
> {
  const filters = normalizeRadarData(rawFilters);
  if (!filters) {
    return { success: false, error: "Invalid radar filters." };
  }

  const auth = await getSignedInUser();
  if (!auth.user) return { success: false, error: auth.error };

  try {
    const jobs = await prisma.job.findMany({
      where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
    });
    const preferences: RadarPreferences = {
      radars: [{ ...filters }],
    };
    const matchingJobs = selectCandidateJobs(jobs, preferences, jobs.length);
    return { success: true, count: matchingJobs.length };
  } catch (error) {
    console.error("[Radars] Unable to calculate the preview count:", error);
    return { success: false, error: "Unable to load this week's match count." };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function sendTestRadarDigest(): Promise<
  | { success: true; count: number; mode: "ai" | "keyword" }
  | { success: false; error: string }
> {
  const auth = await getSignedInUser();
  if (!auth.user) return { success: false, error: auth.error };

  if (!process.env.RESEND_API_KEY?.trim()) {
    return { success: false, error: "Email service is not configured." };
  }

  try {
    const account = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: {
        id: true,
        email: true,
        aiProvider: true,
        encryptedApiKey: true,
        iv: true,
        authTag: true,
        radars: {
          where: { isActive: true },
          select: {
            title: true,
            keywords: true,
            excludeKeywords: true,
            locations: true,
            remoteOnly: true,
          },
        },
      },
    });

    if (!account || account.radars.length === 0) {
      return { success: false, error: "Activate a radar before sending a test digest." };
    }

    const now = new Date();
    const claimed = await prisma.user.updateMany({
      where: {
        id: account.id,
        OR: [
          { lastTestRadarDigestAt: null },
          {
            lastTestRadarDigestAt: {
              lt: new Date(now.getTime() - TEST_DIGEST_COOLDOWN_MS),
            },
          },
        ],
      },
      data: { lastTestRadarDigestAt: now },
    });
    if (claimed.count !== 1) {
      return {
        success: false,
        error: "A test digest was sent recently. Please wait 10 minutes before trying again.",
      };
    }

    const jobs = await prisma.job.findMany({
      where: { createdAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
      orderBy: { createdAt: "desc" },
    });
    const preferences: RadarPreferences = { radars: account.radars };
    const result = await matchJobsForUser({
      user: account,
      preferences,
      candidateJobs: jobs,
    });
    const jobsHtml = result.jobs.length
      ? result.jobs
          .map(
            (job) => `<li style="margin: 0 0 16px"><a href="${escapeHtml(job.link)}">${escapeHtml(job.title)}</a> at ${escapeHtml(job.company)}${job.location ? ` (${escapeHtml(job.location)})` : ""}</li>`,
          )
          .join("")
      : "<li>No matching jobs found in the last 7 days.</li>";
    const html = `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><h1>Your RoleRadar test digest</h1><p>${result.jobs.length} matching ${result.jobs.length === 1 ? "job" : "jobs"} from the last 7 days (${result.mode} matching).</p><ul>${jobsHtml}</ul></div>`;
    const { error } = await resend.emails.send({
      from: getResendFromAddress(),
      to: account.email,
      subject: `RoleRadar Test Digest (${result.jobs.length} matches)`,
      html,
    });

    if (error) {
      console.error("[Radars] Resend failed to send the test digest:", error);
      return { success: false, error: "Unable to send the test digest email." };
    }

    return { success: true, count: result.jobs.length, mode: result.mode };
  } catch (error) {
    console.error("[Radars] Unable to generate the test digest:", error);
    return { success: false, error: "Unable to send the test digest." };
  }
}

export async function toggleRadarActive(
  rawRadarId: unknown,
): Promise<
  | { success: true; isActive: boolean }
  | { success: false; error: string }
> {
  if (typeof rawRadarId !== "string" || !rawRadarId.trim()) {
    return { success: false, error: "Select a valid radar." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return { success: false, error: "Unable to load your account." };
  }

  if (!user) {
    return { success: false, error: "Sign in before updating a radar." };
  }

  try {
    const radar = await prisma.radar.findFirst({
      where: { id: rawRadarId, userId: user.id },
      select: { isActive: true },
    });
    if (!radar) {
      return { success: false, error: "Radar not found." };
    }

    const isActive = !radar.isActive;
    const updated = await prisma.radar.updateMany({
      where: { id: rawRadarId, userId: user.id, isActive: radar.isActive },
      data: { isActive },
    });

    if (updated.count !== 1) {
      return {
        success: false,
        error: "This radar changed. Refresh and try again.",
      };
    }

    revalidatePath("/dashboard");
    return { success: true, isActive };
  } catch {
    return { success: false, error: "Unable to update this radar." };
  }
}

export async function deleteRadar(
  rawRadarId: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  if (typeof rawRadarId !== "string" || !rawRadarId.trim()) {
    return { success: false, error: "Select a valid radar." };
  }

  let user: Awaited<ReturnType<typeof syncCurrentUser>>;
  try {
    user = await syncCurrentUser();
  } catch {
    return { success: false, error: "Unable to load your account." };
  }

  if (!user) {
    return { success: false, error: "Sign in before deleting a radar." };
  }

  try {
    const deleted = await prisma.radar.deleteMany({
      where: { id: rawRadarId, userId: user.id },
    });
    if (deleted.count !== 1) {
      return { success: false, error: "Radar not found." };
    }
  } catch {
    return { success: false, error: "Unable to delete this radar." };
  }

  revalidatePath("/dashboard");
  return { success: true };
}
