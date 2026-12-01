import type { Metadata } from "next";
import FaqSection from "@/components/landing-page/FaqSection";
import Navbar from "@/components/landing-page/hero/navbar";

export const metadata: Metadata = {
  title: "FAQ — RoleRadar",
  description:
    "Frequently asked questions about RoleRadar's automated job scraping, BYOK AI matching, and daily email digests.",
};

export default function FaqPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#F3EDE4]">
      <Navbar />
      <main className="flex-1 pt-[76px]">
        <FaqSection />
      </main>
      <footer className="border-t border-white/10 bg-[#09090B] py-8 text-center text-xs text-zinc-500">
        RoleRadar &bull; Automated Career Intelligence
      </footer>
    </div>
  );
}
