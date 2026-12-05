import { Hero } from "@/components/hero/hero";
import { Demo, Footer, HowItWorks, Impact, Partners, Problem, Seam } from "@/components/sections/sections";

export default function Home() {
  return (
    <>
      <main>
        <Hero />
        <Problem />
        <Seam />
        <HowItWorks />
        <Demo />
        <Partners />
        <Seam />
        <Impact />
      </main>
      <Footer />
    </>
  );
}
