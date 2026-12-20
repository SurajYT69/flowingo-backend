import { Hero, Nav } from "@/components/site/hero";
import { Faq, Footer, Pricing, Problem, Proof, Setup, Tools, Trust } from "@/components/site/sections";

export default function Page() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Proof />
        <Problem />
        <Tools />
        <Setup />
        <Trust />
        <Pricing />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
