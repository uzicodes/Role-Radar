import { Resend } from "resend";

const globalForResend = globalThis as unknown as {
  resend: Resend | undefined;
};

export const resend =
  globalForResend.resend ??
  new Resend(process.env.RESEND_API_KEY || "re_placeholder");

export function getResendFromAddress(): string {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    "RoleRadar <onboarding@resend.dev>"
  );
}

if (process.env.NODE_ENV !== "production") {
  globalForResend.resend = resend;
}
