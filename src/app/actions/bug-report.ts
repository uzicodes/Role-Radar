"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { headers } from "next/headers";
import { resend } from "@/lib/resend";

const BUG_CATEGORIES = [
  "UI / Visual",
  "Scraper / Jobs",
  "AI Matching / BYOK",
  "Email Digest",
  "Other",
] as const;

export type BugCategory = (typeof BUG_CATEGORIES)[number];

export interface SubmitBugReportInput {
  title: string;
  category: string;
  description: string;
  reporterEmail?: string;
  pageUrl?: string;
  website?: string; // Honeypot field
}

export type SubmitBugReportResult =
  | { success: true }
  | { success: false; error: string };

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const inMemoryRateLimit = new Map<string, number[]>();

function isValidBugCategory(value: string): value is BugCategory {
  return BUG_CATEGORIES.some((category) => category === value);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function sanitizePageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    if (trimmed.startsWith("/")) {
      return trimmed;
    }
  }

  return null;
}

async function getRequesterIdentifier(clerkUserId: string | null): Promise<string> {
  if (clerkUserId) {
    return `user:${clerkUserId}`;
  }

  try {
    const headerStore = await headers();
    const forwardedFor = headerStore.get("x-forwarded-for");
    const ip =
      forwardedFor?.split(",")[0]?.trim() ||
      headerStore.get("x-real-ip")?.trim() ||
      "anonymous";
    return `ip:${ip}`;
  } catch {
    return "ip:anonymous";
  }
}

async function isRateLimited(identifier: string): Promise<boolean> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (upstashUrl && upstashToken) {
    try {
      const windowSeconds = Math.ceil(RATE_LIMIT_WINDOW_MS / 1000);
      const key = `ratelimit:bug_report:${identifier}`;
      const response = await fetch(`${upstashUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, windowSeconds, "NX"],
        ]),
        signal: AbortSignal.timeout(3000),
      });

      if (response.ok) {
        const result = (await response.json()) as Array<{ result?: number }>;
        const count = result?.[0]?.result;
        if (typeof count === "number") {
          return count > RATE_LIMIT_MAX_REQUESTS;
        }
      }
    } catch {
      // Fall back to in-memory rate limiting if Upstash is unreachable.
    }
  }

  const now = Date.now();
  const recent = (inMemoryRateLimit.get(identifier) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  );

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    inMemoryRateLimit.set(identifier, recent);
    return true;
  }

  recent.push(now);
  inMemoryRateLimit.set(identifier, recent);
  return false;
}

export async function submitBugReport(
  input: SubmitBugReportInput,
): Promise<SubmitBugReportResult> {
  // Honeypot trap: silently accept spam submissions without sending emails.
  if (typeof input?.website === "string" && input.website.trim().length > 0) {
    return { success: true };
  }

  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const category =
    typeof input?.category === "string" ? input.category.trim() : "";
  const description =
    typeof input?.description === "string" ? input.description.trim() : "";
  const rawEmail =
    typeof input?.reporterEmail === "string" ? input.reporterEmail.trim() : "";

  if (title.length < 3) {
    return {
      success: false,
      error: "Please enter a bug title (at least 3 characters).",
    };
  }

  if (title.length > 200) {
    return {
      success: false,
      error: "Bug title must be 200 characters or fewer.",
    };
  }

  if (!isValidBugCategory(category)) {
    return {
      success: false,
      error: "Please select a valid bug category.",
    };
  }

  if (description.length < 10) {
    return {
      success: false,
      error: "Please describe the issue or steps to reproduce (at least 10 characters).",
    };
  }

  if (description.length > 5000) {
    return {
      success: false,
      error: "Description must be 5,000 characters or fewer.",
    };
  }

  if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    return {
      success: false,
      error: "Please enter a valid email address or leave it blank.",
    };
  }

  let clerkId: string | null = null;
  let accountEmail: string | null = null;

  try {
    const authResult = await auth();
    clerkId = authResult.userId ?? null;

    if (clerkId) {
      const user = await currentUser();
      accountEmail = user?.primaryEmailAddress?.emailAddress ?? null;
    }
  } catch {
    // Allow anonymous bug reporting even if Clerk context is unavailable.
  }

  const rateLimitKey = await getRequesterIdentifier(clerkId);
  if (await isRateLimited(rateLimitKey)) {
    return {
      success: false,
      error: "You have submitted several bug reports recently. Please try again in a few minutes.",
    };
  }

  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  if (!resendApiKey) {
    console.error("[Bug Report] RESEND_API_KEY is missing.");
    return {
      success: false,
      error: "Bug reporting email service is not configured right now.",
    };
  }

  const recipientEmail =
    process.env.BUG_REPORT_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    "utsho8chowdhury@gmail.com";
  const fromAddress =
    process.env.EMAIL_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    "RoleRadar <onboarding@resend.dev>";

  const reporterContact = rawEmail || accountEmail || null;
  const pageUrl = sanitizePageUrl(input?.pageUrl);
  const reportedAt = new Date().toLocaleString("en-US", {
    timeZone: "Asia/Dhaka",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const titleSafe = escapeHtml(title);
  const categorySafe = escapeHtml(category);
  const descriptionHtml = escapeHtml(description).replace(/\n/g, "<br />");
  const reporterEmailSafe = reporterContact
    ? escapeHtml(reporterContact)
    : "Anonymous (not provided)";
  const accountEmailSafe = accountEmail ? escapeHtml(accountEmail) : null;
  const clerkIdSafe = clerkId ? escapeHtml(clerkId) : "Anonymous visitor";
  const pageUrlSafe = pageUrl ? escapeHtml(pageUrl) : "Not captured";

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>RoleRadar Bug Report</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #090a0f; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #e4e4e7;">
        <div style="max-width: 600px; margin: 0 auto; padding: 28px 16px;">
          <div style="background-color: #121215; border: 1px solid #27272a; border-radius: 16px; overflow: hidden;">
            <div style="padding: 22px 24px; border-bottom: 1px solid #27272a; background: linear-gradient(135deg, #16181d 0%, #121215 100%);">
              <span style="display: inline-block; background-color: rgba(85, 221, 74, 0.14); color: #55DD4A; border: 1px solid rgba(85, 221, 74, 0.35); border-radius: 9999px; padding: 3px 10px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                ${categorySafe}
              </span>
              <h1 style="margin: 12px 0 4px 0; font-size: 20px; font-weight: 700; color: #f4f4f5; line-height: 1.35;">
                ${titleSafe}
              </h1>
              <p style="margin: 0; font-size: 12px; color: #a1a1aa;">
                Submitted ${escapeHtml(reportedAt)} (BST)
              </p>
            </div>

            <div style="padding: 22px 24px;">
              <h2 style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #a1a1aa;">
                Description / Steps to Reproduce
              </h2>
              <div style="background-color: #18181b; border: 1px solid #27272a; border-radius: 10px; padding: 14px; font-size: 14px; color: #f4f4f5; line-height: 1.6;">
                ${descriptionHtml}
              </div>

              <table style="width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px;">
                <tr>
                  <td style="padding: 6px 0; color: #a1a1aa; width: 130px;">Reporter Email:</td>
                  <td style="padding: 6px 0; color: #f4f4f5;">${reporterEmailSafe}</td>
                </tr>
                ${
                  accountEmailSafe && rawEmail && accountEmailSafe !== escapeHtml(rawEmail)
                    ? `
                <tr>
                  <td style="padding: 6px 0; color: #a1a1aa;">Account Email:</td>
                  <td style="padding: 6px 0; color: #f4f4f5;">${accountEmailSafe}</td>
                </tr>`
                    : ""
                }
                <tr>
                  <td style="padding: 6px 0; color: #a1a1aa;">Clerk ID:</td>
                  <td style="padding: 6px 0; color: #f4f4f5; font-family: monospace; font-size: 12px;">${clerkIdSafe}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #a1a1aa;">Page URL:</td>
                  <td style="padding: 6px 0; color: #55DD4A; word-break: break-all;">${
                    pageUrl
                      ? `<a href="${pageUrlSafe}" style="color: #55DD4A; text-decoration: underline;">${pageUrlSafe}</a>`
                      : pageUrlSafe
                  }</td>
                </tr>
              </table>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;

  try {
    const { error } = await resend.emails.send({
      from: fromAddress,
      to: recipientEmail,
      subject: `[Role-Radar Bug] ${category}: ${title}`,
      ...(reporterContact ? { replyTo: reporterContact } : {}),
      html,
    });

    if (error) {
      console.error("[Bug Report] Resend API error:", error);
      return {
        success: false,
        error: "Failed to send bug report. Please try again in a moment.",
      };
    }

    return { success: true };
  } catch (error) {
    console.error("[Bug Report] Failed to send bug report email:", error);
    return {
      success: false,
      error: "Unexpected error submitting bug report. Please try again.",
    };
  }
}
