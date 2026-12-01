import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Show, UserButton } from "@clerk/nextjs";
import {
  BugReportModalProvider,
  BugReportTrigger,
} from "@/components/landing-page/BugReportModal";
import SmoothNavLink from "@/components/landing-page/hero/SmoothNavLink";

const navigationTextStyle = {
  fontFamily: "Graphik, sans-serif",
  fontSize: "14px",
  fontWeight: 500,
  lineHeight: "20px",
  letterSpacing: "0.25px",
  color: "#e3ded9",
};

export default function Navbar() {
  return (
    <BugReportModalProvider>
      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/5 bg-[#00403A]/90 backdrop-blur-md">
        <nav
          aria-label="Main navigation"
          className="relative mx-auto flex h-[76px] w-full max-w-[1440px] items-center justify-between px-4 sm:px-6"
        >
          <Link
            aria-label="RoleRadar home"
            className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-[#F3EDE4] sm:text-[22px]"
            href="/"
          >
            <Image
              alt=""
              aria-hidden="true"
              className="h-7 w-7 object-contain sm:h-8 sm:w-8"
              height={32}
              src="/logo.webp"
              width={32}
            />
            <span>RoleRadar</span>
          </Link>

          <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-8 md:flex">
            <Link
              className="transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#55DD4A]"
              href="/#how-it-works"
              style={navigationTextStyle}
            >
              HOW IT WORK&apos;S
            </Link>
            <SmoothNavLink
              className="transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#55DD4A]"
              href="/#faq"
              style={navigationTextStyle}
              targetId="faq"
            >
              FAQs
            </SmoothNavLink>
            <Link
              className="transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#55DD4A]"
              href="/#contacts"
              style={navigationTextStyle}
            >
              CONTACTS
            </Link>
            <BugReportTrigger
              className="cursor-pointer transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#55DD4A]"
              style={navigationTextStyle}
            >
              BUG REPORT
            </BugReportTrigger>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-3">
            <SmoothNavLink
              className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#566053] px-2.5 text-xs font-medium tracking-[0.25px] text-[#e3ded9] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] md:hidden"
              href="/#faq"
              targetId="faq"
            >
              FAQs
            </SmoothNavLink>
            <BugReportTrigger
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] border border-[#566053] px-2.5 text-xs font-medium tracking-[0.25px] text-[#e3ded9] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] md:hidden"
            >
              BUG REPORT
            </BugReportTrigger>
            <Suspense
              fallback={
                <Link
                  className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#566053] px-3 text-xs font-medium tracking-[0.25px] text-[#e3ded9] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] sm:h-[42px] sm:px-4 sm:text-[14px]"
                  href="/sign-in"
                >
                  LOGIN
                </Link>
              }
            >
              <Show when="signed-out">
                <Link
                  href="/sign-in"
                  className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#566053] px-3 text-xs font-medium tracking-[0.25px] text-[#e3ded9] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] sm:h-[42px] sm:px-4 sm:text-[14px]"
                >
                  LOGIN
                </Link>
              </Show>
              <Show when="signed-in">
                <Link
                  className="inline-flex h-9 items-center justify-center rounded-[10px] border border-[#566053] px-3 text-xs font-medium tracking-[0.25px] text-[#e3ded9] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#55DD4A] sm:h-[42px] sm:px-4 sm:text-[14px]"
                  href="/dashboard"
                >
                  DASHBOARD
                </Link>
                <UserButton />
              </Show>
            </Suspense>
          </div>
        </nav>
      </header>
    </BugReportModalProvider>
  );
}
