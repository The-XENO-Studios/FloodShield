import { Hero } from "@/components/hero/hero";
import { LogoLoader } from "@/components/hero/logo-loader";
import { QuiltStory } from "@/components/quilt/quilt-story";
import { ScrollStory } from "@/components/scroll-story";
import { Demo, Footer, HowItWorks, Impact, Partners, Problem, Seam } from "@/components/sections/sections";

export default function Home() {
  return (
    <>
      {/* outside the hero, so nothing on the page can ever cover it */}
      <LogoLoader label="Loading FloodShield" />
      <main>
        {/* on desktop the hero and the quilt section play as one pinned scene: the map flies into her lap */}
        <Hero>
          <QuiltStory />
        </Hero>
        <Problem />
        <Seam />
        <HowItWorks />
        <Demo />
        <Partners />
        <Seam />
        <Impact />
      </main>
      <Footer />
      <ScrollStory />
    </>
  );
}
