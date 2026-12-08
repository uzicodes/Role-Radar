import type { Metadata } from "next";
import Navbar from "@/components/landing-page/hero/navbar";

export const metadata: Metadata = {
  title: "How It Works — RoleRadar",
  description:
    "Learn how RoleRadar finds new roles, removes duplicate listings, and delivers a personalized job digest.",
};

export default function HowItWorksPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F3EDE4] text-[#00403A]">
      <Navbar />
      <main className="flex-1 pt-[76px]">
        <section
          aria-labelledby="how-it-works-heading"
          className="px-6 py-16 sm:py-24"
        >
          <div className="mx-auto max-w-4xl text-center">
            <h1
              id="how-it-works-heading"
              className="text-3xl font-bold tracking-tight sm:text-4xl"
            >
              How It Works
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed sm:text-base">
              RoleRadar scans supported career sites for new roles, removes
              duplicate listings, and delivers a daily job digest. Connect your
              own AI provider key to rank and summarize the jobs for you.
            </p>
          </div>
        </section>
      </main>
      <footer className="border-t border-[#00403A]/10 py-8 text-center text-xs text-[#00403A]/60">
        RoleRadar &bull; Automated Career Intelligence
      </footer>
    </div>
  );
}
