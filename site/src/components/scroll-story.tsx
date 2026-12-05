"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel);

// Smooth scrolling (Lenis) and the scroll story out of the hero.
//
// Desktop: the hero and "Many plots, one quilt" play as one pinned scene. The words fade,
// the navbar floats off into a rounded bar, the map closes into a round quilt with a stitched
// rim, tilts into a 3D disc and lands in the village woman's lap as her section slides up;
// then the thread draws itself and the words fade in.
// Phones: no pin. The navbar turns into a menu button, the hero words stay put, and the quilt
// drops into her lap. Tablets: the navbar floats and the words fade.
// Reduced motion: no animation; the navbar simply turns into the floating bar once you scroll.
export function ScrollStory() {
  useEffect(() => {
    if (reduced()) return;
    const html = document.documentElement;
    // Phones keep their own touch scrolling; Lenis smooths the mouse wheel and trackpad,
    // and glides to sections when an on-page link (#demo, #banks...) is clicked.
    const lenis = new Lenis({ autoRaf: false, anchors: true, allowNestedScroll: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // no scrolling while the logo loader is showing
    const sync = () => {
      if (html.hasAttribute("data-loading")) lenis.stop();
      else {
        lenis.start();
        ScrollTrigger.refresh();
      }
    };
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(html, { attributeFilter: ["data-loading"] });

    return () => {
      watch.disconnect();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  useGSAP(() => {
    const html = document.documentElement;
    const root = $("[data-scene-root]");
    const hero = $("[data-hero]");
    const header = $("[data-header]");
    const map = $("[data-map-layer]");
    const rim = $("[data-quilt-rim]");
    const edge = $("[data-quilt-edge]");
    const quilt = $("[data-quilt]");
    const woman = $<SVGSVGElement>("[data-woman]");
    const lapQuilt = $<SVGGElement>("[data-lap-quilt]");
    const words = $("[data-quilt-words]");
    const thread = $<SVGPathElement>("[data-thread]");
    const rimStitch = $<SVGEllipseElement>("[data-rim-stitch]");
    const panel = $("[data-panel]");
    const seam = $("[data-panel-seam]");
    if (!root || !hero || !header || !map || !rim || !edge || !quilt || !woman || !lapQuilt || !words || !thread || !rimStitch) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        desktop: "(min-width: 900px) and (min-height: 560px) and (hover: hover) and (prefers-reduced-motion: no-preference)",
        motion: "(prefers-reduced-motion: no-preference)",
        phone: "(max-width: 900px)",
      },
      (context) => {
        const { desktop, motion, phone } = context.conditions as { desktop: boolean; motion: boolean; phone: boolean };
        // phones: once you scroll, the navbar turns into one round menu button (see hero.module.css)
        if (phone)
          ScrollTrigger.create({
            start: 60,
            end: "max",
            onToggle: (self) => (self.isActive ? header.setAttribute("data-floating", "") : header.removeAttribute("data-floating")),
          });

        // the problem section's seam sews itself as it arrives
        if (motion && panel && seam)
          gsap.fromTo(
            seam,
            { "--sew": 0 },
            { "--sew": 1, ease: "none", scrollTrigger: { trigger: panel, start: "top bottom", end: "top 25%", scrub: 0.6 } },
          );

        if (!motion) {
          // reduced motion: no animation, the navbar just becomes the floating bar once you scroll
          ScrollTrigger.create({
            start: 40,
            end: "max",
            onToggle: (self) => header.style.setProperty("--float", self.isActive && !phone ? "1" : "0"),
          });
          return () => header.removeAttribute("data-floating");
        }

        if (!desktop) {
          // phones and tablets: no pin. Phones get the menu button and keep the hero words as they are;
          // tablets get the floating bar and the words fade.
          if (!phone)
            gsap
              .timeline({ scrollTrigger: { trigger: hero, start: "top top", end: "+=45%", scrub: 0.4 } })
              .fromTo(header, { "--float": 0 }, { "--float": 1, ease: "none" }, 0)
              .fromTo(hero, { "--out": 0 }, { "--out": 1, ease: "none" }, 0);
          gsap.from(lapQuilt, {
            y: -90,
            opacity: 0,
            duration: 0.9,
            ease: "bounce.out",
            scrollTrigger: { trigger: woman, start: "top 75%", toggleActions: "play none none reverse" },
          });
          return () => header.removeAttribute("data-floating");
        }

        // ---------- desktop: the pinned scene ----------
        html.dataset.scene = "on";
        gsap.set(lapQuilt, { autoAlpha: 0 });

        const W = () => innerWidth;
        const H = () => hero.clientHeight;
        const D = () => Math.min(H() * 0.5, 440); // the round quilt's size before it tilts
        const cx = () => W() / 2;
        const cy = () => H() * 0.5;
        // the quilt's resting place in her lap, measured from the drawing (ignoring the slide)
        const lap = () => {
          const r = woman.getBoundingClientRect(), base = root.getBoundingClientRect();
          const slide = parseFloat(quilt.style.getPropertyValue("--slide")) || 0;
          return { x: r.left - base.left + (r.width * 240) / 480, y: r.top - base.top - slide + (r.height * 319) / 440, rx: (r.width * 118) / 480 };
        };
        const circle = () => `inset(${cy() - D() / 2}px ${W() - cx() - D() / 2}px ${H() - cy() - D() / 2}px ${cx() - D() / 2}px round ${D() / 2}px)`;

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "+=260%",
            pin: true,
            scrub: 0.7,
            invalidateOnRefresh: true,
            onUpdate: (self) => (hero.dataset.out = String(self.progress > 0.2)),
          },
        });
        tl.set([rim, edge], { width: D, height: D, left: () => cx() - D() / 2, top: () => cy() - D() / 2, transformOrigin: "50% 50%" }, 0)
          .set(map, { transformOrigin: () => `${cx()}px ${cy()}px` }, 0)
          // 1. the words fade, the navbar floats off, the map closes into a round quilt
          .fromTo(header, { "--float": 0 }, { "--float": 1, duration: 0.18 }, 0)
          .fromTo(hero, { "--out": 0 }, { "--out": 1, duration: 0.16 }, 0)
          .fromTo(map, { clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: circle, duration: 0.24, ease: "power2.inOut" }, 0)
          .fromTo(rim, { opacity: 0 }, { opacity: 1, duration: 0.08 }, 0.18)
          // 2. she slides up first; the quilt shrinks and tilts into a disc where it is,
          //    then glides sideways into her lap, so it never passes over her face
          .fromTo(quilt, { "--slide": () => `${H()}px` }, { "--slide": "0px", duration: 0.24, ease: "power2.out" }, 0.24)
          .fromTo(
            [map, rim, edge],
            { rotationX: 0, scale: 1 },
            { rotationX: 70, scale: () => lap().rx / (D() / 2), transformPerspective: 1400, duration: 0.18, ease: "power2.inOut" },
            0.22,
          )
          .fromTo(edge, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.28)
          .fromTo(
            [map, rim, edge],
            { x: 0, y: 0 },
            { x: () => lap().x - cx(), y: () => lap().y - cy(), duration: 0.2, ease: "power2.inOut" },
            0.42,
          )
          // 3. she stitches: the thread draws itself and a red running stitch rings the quilt
          .fromTo(thread, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.12 }, 0.66)
          .fromTo(rimStitch, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0.68)
          .fromTo(words, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.16 }, 0.6)
          // 4. hold, so there is time to read
          .to({}, { duration: 0.22 }, 0.78);

        return () => {
          delete html.dataset.scene;
          delete hero.dataset.out;
        };
      },
    );
    return () => mm.revert();
  });

  return null;
}
