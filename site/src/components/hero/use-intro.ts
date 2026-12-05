"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import type { RefObject } from "react";
import type { Lang } from "@/lib/use-lang";
import { loaded, preloadOrderMap } from "./flood-reveal";

gsap.registerPlugin(SplitText, useGSAP);

type MapControls = { start: () => void; grow: () => Promise<void> };

// The opening, played once per page load. The head script sets data-intro on <html>:
//  "full" on desktop: dry land, the flood grows in, the payout pins pop up, the headline rises
//          letter by letter, then the subtitle, buttons and dates fade in.
//  "text" on phones and tablets: only the headline and the fade-in, with the map already flooded.
//  nothing when the visitor asked for less motion.
export function useIntro(hero: RefObject<HTMLElement | null>, lang: Lang, map: MapControls) {
  useGSAP(
    () => {
      const root = hero.current;
      const mode = document.documentElement.dataset.intro;
      if (!root || !mode) return;
      // On a slow device or connection the opening would only make people wait, so show everything at once.
      const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      if (performance.now() > 2500 || net?.saveData || /2g|3g/.test(net?.effectiveType ?? "")) {
        root.setAttribute("data-intro", "done");
        return;
      }
      const full = mode === "full";
      root.setAttribute("data-intro", "play");

      const q = gsap.utils.selector(root);
      const title = q("h1")[0] as HTMLElement;
      const rest = q("[data-intro-rest]");
      const pins = q("[data-pin]");
      gsap.set(title, { autoAlpha: 0 });
      gsap.set(rest, { autoAlpha: 0, y: 14 });
      let split: SplitText | undefined;
      let stopped = false;
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

      async function play() {
        if (full) {
          map.start();
          gsap.set(pins, { "--pop": 0 });
          const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
          const pictures = q(`[data-pic="${theme}"] img`) as HTMLImageElement[];
          await Promise.race([
            Promise.all([...pictures.map(loaded), preloadOrderMap(), document.fonts.ready]),
            wait(2000),
          ]);
          if (stopped) return;
          await wait(250);
          await map.grow();
          if (stopped) return;
        } else {
          await Promise.race([document.fonts.ready, wait(500)]);
          if (stopped) return;
        }

        // Bangla letters join together, so Bangla rises word by word.
        split = SplitText.create(
          title,
          lang === "bn" ? { type: "lines,words", mask: "lines", linesClass: "intro-l" } : { type: "lines,words,chars", mask: "lines", linesClass: "intro-l" },
        );
        const parts = lang === "bn" ? split.words : split.chars;
        gsap.set(parts, { yPercent: 118 });
        gsap.set(title, { autoAlpha: 1 });

        const tl = gsap.timeline({
          onComplete: () => {
            split?.revert();
            root!.setAttribute("data-intro", "done");
          },
        });
        const words = full ? 0.25 : 0.05;
        if (full) tl.to(pins, { "--pop": 1, duration: 0.6, ease: "back.out(2.2)", stagger: 0.14 }, 0);
        tl.to(parts, { yPercent: 0, duration: 0.85, ease: "expo.out", stagger: lang === "bn" ? 0.07 : 0.022 }, words).to(
          rest,
          { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out", stagger: 0.1 },
          words + (lang === "bn" ? 0.35 : 0.5),
        );
      }
      play();

      return () => {
        stopped = true;
        split?.revert();
      };
    },
    { scope: hero },
  );
}
