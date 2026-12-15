import { Nav } from "@/components/sections/Nav";
import { Hero } from "@/components/sections/Hero";
import { NicheMarquee } from "@/components/sections/NicheMarquee";
import { AudienceSwitcher } from "@/components/sections/AudienceSwitcher";
import { HowItWorks } from "@/components/sections/HowItWorks";
import { Features } from "@/components/sections/Features";
import { LiveDemo } from "@/components/sections/LiveDemo";
import { Why } from "@/components/sections/Why";
import { Faq } from "@/components/sections/Faq";
import { Waitlist } from "@/components/sections/Waitlist";
import { Footer } from "@/components/sections/Footer";

export default function Home() {
  return (
    <>
      <Nav />
      <main id="main">
        <Hero />
        <NicheMarquee />
        <AudienceSwitcher />
        <HowItWorks />
        <Features />
        <LiveDemo />
        <Why />
        <Faq />
        <Waitlist />
      </main>
      <Footer />
    </>
  );
}
