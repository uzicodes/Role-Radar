import FaqSection from "@/components/landing-page/FaqSection";
import HeroSection from "@/components/landing-page/hero/HeroSection";
import Navbar from "@/components/landing-page/hero/navbar";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-[#F3EDE4]">
      <Navbar />
      <main>
        <HeroSection />
        <FaqSection />
      </main>
      <footer className="border-t border-white/10 bg-[#09090B] py-8 text-center text-xs text-zinc-500">
        RoleRadar &bull; Automated Career Intelligence
      </footer>
    </div>
  );
}
