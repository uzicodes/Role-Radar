import { AiProvider } from "@prisma/client";
import { NextResponse } from "next/server";
import { Resend } from "resend";
import {
  MAX_CANDIDATE_JOBS,
  matchJobsForUser,
  selectCandidateJobs,
  type CandidateJob,
  type MatchedJob,
  type RadarRule,
  type RadarPreferences,
  type UserMatchCredentials,
} from "@/lib/ai-matcher";
import { getProviderLabel } from "@/lib/ai-provider";
import {
  categorizeJobRole,
  ROLE_CATEGORIES,
  type RoleCategory,
} from "@/lib/categorizeRole";
import { prisma } from "@/lib/prisma";
import { getResendFromAddress } from "@/lib/resend";

const USER_BATCH_SIZE = 5;

interface DigestRecipient extends UserMatchCredentials {
  id: string;
  email: string;
  radars: RadarRule[];
}

interface DigestSendOutcome {
  userId: string;
  mode: "ai" | "keyword";
  candidateCount: number;
  emailId?: string;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getDhakaTodayString(): string {
  const dhakaParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Dhaka",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatToParts(new Date());

  const month = dhakaParts.find((p) => p.type === "month")?.value || "";
  const day = dhakaParts.find((p) => p.type === "day")?.value || "";
  const year = dhakaParts.find((p) => p.type === "year")?.value || "";
  return `${month} ${day} ${year}`.trim();
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function renderModeBadge(mode: "ai" | "keyword", provider?: AiProvider): string {
  if (mode === "ai" && provider) {
    const labelSafe = escapeHtml(getProviderLabel(provider));
    return `
      <span style="display: inline-block; background-color: rgba(16, 185, 129, 0.14); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 9999px; padding: 3px 10px; font-size: 11px; font-weight: 700;">
        Curated by ${labelSafe} AI
      </span>
    `;
  }

  return `
    <span style="display: inline-block; background-color: rgba(148, 163, 184, 0.14); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.3); border-radius: 9999px; padding: 3px 10px; font-size: 11px; font-weight: 700;">
      Standard Keyword Match
    </span>
  `;
}

function buildDigestEmailHtml<T extends CandidateJob>({
  todayString,
  jobs,
  mode,
  provider,
}: {
  todayString: string;
  jobs: MatchedJob<T>[];
  mode: "ai" | "keyword";
  provider?: AiProvider;
}): string {
  const groupedJobs: Record<RoleCategory, MatchedJob<T>[]> = {
    All: [],
    "Full-Stack": [],
    Frontend: [],
    Backend: [],
    "AI / ML & Data": [],
    "DevOps & Cloud": [],
    "QA & Testing": [],
    "Other Roles": [],
  };

  for (const job of jobs) {
    groupedJobs[categorizeJobRole(job.title)].push(job);
  }

  const nonEmptyCategories = ROLE_CATEGORIES.filter(
    (category): category is Exclude<RoleCategory, "All"> =>
      category !== "All" && groupedJobs[category].length > 0,
  );
  const categorySummary = nonEmptyCategories
    .map((category) => `${category}: ${groupedJobs[category].length}`)
    .join(" &bull; ");

  const jobsListHtml =
    jobs.length > 0
      ? nonEmptyCategories
          .map((category) => {
            const categoryJobs = groupedJobs[category];
            const categoryJobsHtml = categoryJobs
              .map((job) => {
                const titleSafe = escapeHtml(job.title);
                const companySafe = escapeHtml(job.company);
                const locationSafe = job.location
                  ? escapeHtml(job.location)
                  : null;
                const experienceRequiredSafe = job.experienceRequired?.trim()
                  ? escapeHtml(job.experienceRequired.trim())
                  : null;
                const linkSafe = escapeHtml(job.link);
                const aiSummarySafe = job.aiSummary
                  ? escapeHtml(job.aiSummary)
                  : null;

                const detailsHtml =
                  locationSafe || experienceRequiredSafe
                    ? `<div style="font-size: 12px; color: #cbd5e1;">${locationSafe ?? ""}${locationSafe && experienceRequiredSafe ? " &bull; " : ""}${experienceRequiredSafe ? `<span style="display: inline-block; background-color: rgba(56,189,248,0.12); color: #7dd3fc; border: 1px solid rgba(56,189,248,0.3); border-radius: 9999px; padding: 2px 7px; font-size: 11px;">${experienceRequiredSafe}</span>` : ""}</div>`
                    : "";

                const aiSummaryHtml = aiSummarySafe
                  ? `<p style="margin: 10px 0 0 0; padding: 9px 11px; background-color: rgba(15, 23, 42, 0.7); border-left: 3px solid #34d399; border-radius: 6px; font-size: 12px; color: #e2e8f0; line-height: 1.5;">${aiSummarySafe}</p>`
                  : "";

                const scoreBadgeHtml =
                  typeof job.relevanceScore === "number"
                    ? `<span style="display: inline-block; margin-left: 8px; background-color: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.35); border-radius: 9999px; padding: 1px 7px; font-size: 10px; font-weight: 700;">${job.relevanceScore}% Fit</span>`
                    : "";

                return `
                  <div style="background-color: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 18px; margin-bottom: 12px;">
                    <div style="margin-bottom: 12px;">
                      <div style="font-size: 11px; color: #38bdf8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; margin-bottom: 6px;">
                        ${companySafe}${scoreBadgeHtml}
                      </div>
                      <h3 style="margin: 0 0 8px 0; font-size: 17px; line-height: 1.35;">
                        <a href="${linkSafe}" target="_blank" rel="noopener noreferrer" style="color: #ffffff; font-weight: 700; text-decoration: none;">
                          ${titleSafe}
                        </a>
                      </h3>
                      ${detailsHtml}
                      ${aiSummaryHtml}
                    </div>
                    <a href="${linkSafe}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #38bdf8; color: #0f172a; padding: 8px 16px; border-radius: 7px; text-decoration: none; font-weight: 700; font-size: 12px;">
                      View Role &rarr;
                    </a>
                  </div>
                `;
              })
              .join("");

            return `
              <div style="margin: 18px 0 8px 0;">
                <div style="display: table; width: 100%; border-bottom: 1px solid #334155; padding-bottom: 8px; margin-bottom: 12px;">
                  <span style="display: table-cell; color: #38bdf8; font-size: 16px; font-weight: 800;">
                    ${category}
                  </span>
                  <span style="display: table-cell; width: 1%; text-align: right;">
                    <span style="display: inline-block; background-color: rgba(56,189,248,0.15); color: #38bdf8; border: 1px solid rgba(56,189,248,0.35); border-radius: 9999px; padding: 3px 9px; font-size: 11px; font-weight: 800;">
                      ${categoryJobs.length}
                    </span>
                  </span>
                </div>
                ${categoryJobsHtml}
              </div>
            `;
          })
          .join("")
      : `
        <div style="background-color: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 24px; margin-bottom: 14px; text-align: center;">
          <h2 style="margin: 0 0 10px 0; font-size: 20px; font-weight: 700; color: #ffffff; line-height: 1.35;">
            No new jobs found today
          </h2>
          <p style="margin: 0; font-size: 14px; color: #cbd5e1; line-height: 1.6;">
            All career boards were scanned successfully, and no new matching listings were posted for ${todayString}.
          </p>
        </div>
      `;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>RoleRadar Daily Digest</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #38bdf8;">
        <div style="max-width: 620px; margin: 0 auto; padding: 28px 16px;">
          <div style="background-color: #1e293b; border: 1px solid #334155; border-radius: 16px; overflow: hidden; box-shadow: 0 12px 30px rgba(0,0,0,0.5);">
            
            <!-- Header Banner -->
            <div style="padding: 24px 28px; background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); border-bottom: 1px solid #334155;">
              <div style="margin-bottom: 10px;">
                <span style="display: inline-block; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #38bdf8; margin-right: 10px;">
                  Daily Intelligence Digest
                </span>
                ${jobs.length > 0 ? renderModeBadge(mode, provider) : ""}
              </div>
              <h1 style="margin: 0; font-size: 24px; font-weight: 800; color: #38bdf8; letter-spacing: -0.5px;">
                RoleRadar
              </h1>
              <p style="margin: 6px 0 0 0; font-size: 14px; color: #cbd5e1;">
                ${todayString} &bull; <strong style="color: #38bdf8;">${jobs.length}</strong> ${jobs.length === 1 ? "role" : "roles"} captured today
              </p>
              ${jobs.length > 0 ? `<p style="margin: 8px 0 0 0; font-size: 12px; color: #94a3b8; line-height: 1.6;">${categorySummary}</p>` : ""}
            </div>

            <!-- Digest Status -->
            <div style="padding: 22px 24px 10px 24px;">
              ${jobsListHtml}
            </div>

            <!-- Footer -->
            <div style="padding: 18px 24px; background-color: #0f172a; border-top: 1px solid #334155; text-align: center; color: #94a3b8; font-size: 11px; line-height: 1.6;">
              <p style="margin: 0 0 4px 0; font-weight: 600; color: #38bdf8;">RoleRadar &bull; Autonomous Career Crawler</p>
              <p style="margin: 0; color: #94a3b8;">Dispatched automatically once daily at 9:00 PM BST</p>
            </div>

          </div>
        </div>
      </body>
    </html>
  `;
}

async function processUserDigest<T extends CandidateJob>({
  recipient,
  jobs,
  todayString,
  resend,
  fromAddress,
}: {
  recipient: DigestRecipient;
  jobs: T[];
  todayString: string;
  resend: Resend;
  fromAddress: string;
}): Promise<DigestSendOutcome> {
  const preferences: RadarPreferences = { radars: recipient.radars };
  const candidateJobs = selectCandidateJobs(
    jobs,
    preferences,
    MAX_CANDIDATE_JOBS,
  );
  const matchResult = await matchJobsForUser({
    user: recipient,
    preferences,
    candidateJobs,
  });

  const matchedCount = matchResult.jobs.length;
  const subject =
    matchedCount > 0
      ? `RoleRadar Daily Digest - ${todayString} (${matchedCount} New Roles)`
      : `RoleRadar Daily Digest - ${todayString} (0 New Roles Today)`;

  const emailHtml = buildDigestEmailHtml({
    todayString,
    jobs: matchResult.jobs,
    mode: matchResult.mode,
    provider: matchResult.provider,
  });

  const { data, error: resendError } = await resend.emails.send({
    from: fromAddress,
    to: recipient.email,
    subject,
    html: emailHtml,
  });

  if (resendError) {
    throw new Error(
      `Resend error for user ${recipient.id}: ${resendError.message}`,
    );
  }

  return {
    userId: recipient.id,
    mode: matchResult.mode,
    candidateCount: candidateJobs.length,
    emailId: data?.id,
  };
}

export async function GET(request: Request) {
  try {
    // 1. Authentication Check: Validate Bearer CRON_SECRET
    const authHeader = request.headers.get("authorization");
    const cronSecret = process.env.CRON_SECRET;

    if (!cronSecret) {
      console.error(
        "[Daily Digest] Server error: CRON_SECRET is not configured in environment variables.",
      );
      return NextResponse.json(
        { error: "Unauthorized: CRON_SECRET not configured" },
        { status: 401 },
      );
    }

    if (authHeader !== `Bearer ${cronSecret}`) {
      console.warn(
        "[Daily Digest] Unauthorized access attempt with invalid or missing token.",
      );
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Date String Formatting: Format today's date in 'Asia/Dhaka' timezone as "MMM D YYYY"
    const todayString = getDhakaTodayString();
    console.log(
      `[Daily Digest] Running daily digest for date: "${todayString}"`,
    );

    // 3. Query today's deduplicated jobs from Neon PostgreSQL, newest first
    const jobs = await prisma.job.findMany({
      where: {
        scrapedDate: todayString,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    console.log(
      `[Daily Digest] Queried database for scrapedDate="${todayString}". Found ${jobs.length} job(s).`,
    );

    // 4. Verify Resend configuration
    const resendApiKey = process.env.RESEND_API_KEY;
    // 5. Load only users with active radars and their BYOK credentials.
    const users = await prisma.user.findMany({
      where: { radars: { some: { isActive: true } } },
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

    const recipients: DigestRecipient[] = users.filter(
      (user) => user.radars.length > 0,
    );

    if (recipients.length === 0) {
      console.log("[Daily Digest] No users have active radars; skipping dispatch.");
      return NextResponse.json({
        success: true,
        message: "No active radar recipients",
        count: jobs.length,
        candidateCount: 0,
        recipients: 0,
        sentCount: 0,
        failedCount: 0,
        aiMatchedCount: 0,
        keywordFallbackCount: 0,
      });
    }

    if (!resendApiKey) {
      console.error("[Daily Digest] Missing RESEND_API_KEY environment variable.");
      return NextResponse.json(
        {
          success: false,
          error: "Email service not configured (missing RESEND_API_KEY)",
        },
        { status: 500 },
      );
    }

    const fromAddress = getResendFromAddress();

    const resend = new Resend(resendApiKey);
    const batches = chunkArray(recipients, USER_BATCH_SIZE);

    let sentCount = 0;
    let failedCount = 0;
    let aiMatchedCount = 0;
    let keywordFallbackCount = 0;
    let candidateCount = 0;
    let firstEmailId: string | undefined;

    // 6. Filter each user's candidate pool and match independently.
    for (const batch of batches) {
      const results = await Promise.allSettled(
        batch.map((recipient) =>
          processUserDigest({
            recipient,
            jobs,
            todayString,
            resend,
            fromAddress,
          }),
        ),
      );

      for (const result of results) {
        if (result.status === "fulfilled") {
          sentCount += 1;
          if (!firstEmailId && result.value.emailId) {
            firstEmailId = result.value.emailId;
          }
          candidateCount += result.value.candidateCount;
          if (result.value.mode === "ai") {
            aiMatchedCount += 1;
          } else {
            keywordFallbackCount += 1;
          }
        } else {
          failedCount += 1;
          console.error(
            "[Daily Digest] Failed to process recipient:",
            result.reason,
          );
        }
      }
    }

    console.log(
      `[Daily Digest] Completed batch dispatch: sent=${sentCount}, failed=${failedCount}, ai=${aiMatchedCount}, keyword=${keywordFallbackCount}`,
    );

    if (sentCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "All digest email dispatches failed.",
          sentCount,
          failedCount,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      message:
        jobs.length > 0
          ? "Digest email batch completed"
          : "No new jobs found today; status email batch completed",
      count: jobs.length,
      candidateCount,
      recipients: recipients.length,
      sentCount,
      failedCount,
      aiMatchedCount,
      keywordFallbackCount,
      emailId: firstEmailId,
    });
  } catch (error) {
    console.error("[Daily Digest] Internal Server Error:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Internal server error while compiling daily digest",
      },
      { status: 500 },
    );
  }
}