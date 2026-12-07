import HeroSection from "@/components/landing-page/hero/HeroSection";
import FaqSection from "@/components/landing-page/FaqSection";

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="scroll-mt-24 bg-[#F3EDE4] px-6 py-16 text-[#00403A] sm:py-24"
      >
        <div className="mx-auto max-w-4xl text-center">
          <h2
            id="how-it-works-heading"
            className="text-3xl font-bold tracking-tight sm:text-4xl"
          >
            How It Works
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed sm:text-base">
            RoleRadar scans supported career sites for new roles, removes
            duplicate listings, and delivers a daily job digest. Connect your
            own AI provider key to rank and summarize the jobs for you.
          </p>
        </div>
      </section>
      <FaqSection />
    </>
  );
}
