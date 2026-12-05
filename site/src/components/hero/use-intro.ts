"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import type { RefObject } from "react";
import type { Lang } from "@/lib/use-lang";
import { loaded, preloadOrderMap } from "./flood-reveal";

gsap.registerPlugin(SplitText, useGSAP);

type MapControls = { start: () => void; grow: () => Promise<void> };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The loader logo settles, then flies into its spot in the navbar and becomes that logo.
function flyLogo(root: HTMLElement) {
  const loader = document.querySelector<HTMLElement>("[data-loader]");
  const mark = root.querySelector<HTMLElement>("[data-mark]");
  const logo = loader?.querySelector<SVGSVGElement>("svg");
  const done = () => {
    document.documentElement.removeAttribute("data-loading");
    if (loader) loader.style.display = "none";
  };
  if (!loader || !mark || !logo) return Promise.resolve(done());

  // freeze the sewing where it is, then finish drawing every line
  const waves = [...logo.querySelectorAll<SVGPathElement>("[data-wave]")];
  const needle = logo.querySelector<SVGGElement>("[data-needle]");
  waves.forEach((w) => {
    const now = getComputedStyle(w).strokeDashoffset;
    w.style.animation = "none";
    w.style.strokeDashoffset = now;
  });
  if (needle) {
    const now = getComputedStyle(needle).translate;
    needle.style.animation = "none";
    needle.style.translate = now === "none" ? "0px 0px" : now;
  }

  const from = logo.getBoundingClientRect(), to = mark.getBoundingClientRect();
  return new Promise<void>((resolve) => {
    gsap
      .timeline({ onComplete: () => (done(), resolve()) })
      .to(waves, { strokeDashoffset: 0, duration: 0.45, ease: "power2.out", stagger: 0.06 })
      .to(needle, { translate: "0px 0px", duration: 0.3, ease: "power2.out" }, "<")
      .to(
        logo,
        {
          x: to.left + to.width / 2 - (from.left + from.width / 2),
          y: to.top + to.height / 2 - (from.top + from.height / 2),
          scale: to.width / from.width,
          duration: 0.95,
          ease: "power3.inOut",
        },
        "+=0.1",
      )
      .to("[data-loader-bg]", { autoAlpha: 0, duration: 0.7, ease: "power1.inOut" }, "<0.2");
  });
}

// The opening, played once per page load. The head script sets data-intro on <html>:
//  "full" (every screen): the logo loader, then dry land, the flood grows in, the payout pins pop up,
//          the headline rises letter by letter, then the subtitle, buttons and dates fade in.
//  "text" (not used now, kept for a lighter opening): the loader, then only the headline and fade-in.
//  nothing when the visitor asked for less motion (no loader, no opening).
export function useIntro(hero: RefObject<HTMLElement | null>, lang: Lang, map: MapControls) {
  useGSAP(
    () => {
      const root = hero.current;
      const html = document.documentElement;
      const mode = html.dataset.intro;
      if (!root || !mode) return;
      // With data saver on, skip the waiting and show everything at once.
      const net = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (net?.saveData) {
        root.setAttribute("data-intro", "done");
        html.removeAttribute("data-loading");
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
      if (full) {
        map.start();
        gsap.set(pins, { "--pop": 0 });
      }
      let split: SplitText | undefined;
      let stopped = false;

      async function play() {
        // Wait until the map is really ready: its pictures, the flood spread map and the fonts.
        // The loader keeps going meanwhile, for at least a moment so it never just flashes.
        const theme = html.dataset.theme === "dark" ? "dark" : "light";
        const pictures = (q(`[data-pic="${theme}"] img`) as HTMLImageElement[]).slice(0, full ? 2 : 1);
        await Promise.race([
          Promise.all([...pictures.map((p) => loaded(p).catch(() => {})), full ? preloadOrderMap() : null, document.fonts.ready, wait(900)]),
          wait(12000),
        ]);
        if (stopped) return;

        await flyLogo(root!);
        if (stopped) return;

        if (full) {
          await map.grow();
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
