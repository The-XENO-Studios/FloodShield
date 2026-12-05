"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useLang } from "@/lib/use-lang";
import { copy } from "./copy";
import { preloadOrderMap, revealFlood } from "./flood-reveal";
import s from "./hero.module.css";
import { srcSet, views, type Day, type Theme } from "./map-images";
import { useIntro } from "./use-intro";
import { canRunLiveMap, useLiveMap } from "./use-live-map";

const links = ["#how-it-works", "#banks", "#insurers"];

// Where each plot sits on the three map pictures, in percent: wide, mid, tall.
const plots = [
  { at: [60.8, 72.69, 37, 50.88, 33.45, 43.99], ground: [-64, 696] },
  { at: [38.87, 27.8, 8.31, 18.1, -20, 0], ground: [-24, -424] },
  { at: [55.59, 27.26, 37.86, 17.56, 34.84, 14.61], ground: [380, -236] },
] as const;

const ground = plots.map((p) => p.ground);

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function watchTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
function savedTheme(): Theme {
  try {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function MapPicture({ theme, day, alt, className }: { theme: Theme; day: Day; alt: string; className: string }) {
  const [ready, setReady] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // a picture that finished loading before React started never fires onLoad
  useLayoutEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) setReady(true);
  }, []);
  return (
    <picture className={className} data-ready={ready}>
      {views.flatMap((v) =>
        (["avif", "webp"] as const).map((type) => (
          <source
            key={v.name + type}
            media={v.media}
            type={`image/${type}`}
            srcSet={srcSet(v, theme, day, type)}
            sizes={v.sizes}
          />
        )),
      )}
      {/* lazy means the hidden theme's picture is never downloaded */}
      <img
        ref={img}
        src={`/map/wide-${theme}-${day}-1280.webp`}
        alt={alt}
        loading="lazy"
        fetchPriority="high"
        decoding="async"
        draggable={false}
        onLoad={() => setReady(true)}
      />
    </picture>
  );
}

export function Hero({ children }: { children?: React.ReactNode }) {
  const [lang, setLang] = useLang();
  const [day, setDay] = useState<Day>("flood");
  const [dryShown, setDryShown] = useState(false);
  const [wantDry, setWantDry] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [open, setOpen] = useState(0);
  const theme = useSyncExternalStore<Theme>(watchTheme, readTheme, () => "light");
  const liveHost = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const revealRef = useRef<HTMLCanvasElement>(null);
  const live = useLiveMap(liveHost, theme, day, ground);
  // only computers that load the draggable 3D map get the "drag" hint
  const canDrag = useSyncExternalStore(
    () => () => {},
    canRunLiveMap,
    () => false,
  );
  const now = useRef({ day, live, run: 0 });
  useEffect(() => {
    now.current.day = day;
    now.current.live = live;
  });

  // Switch the date. The still picture grows (or drains) the flood the same way the 3D map does.
  async function switchDay(next: Day) {
    if (next === now.current.day) return;
    now.current.day = next;
    setDay(next);
    setWantDry(true);
    if (now.current.live === "on" || matchMedia("(prefers-reduced-motion: reduce)").matches) return setDryShown(next === "dry");
    const run = ++now.current.run;
    await new Promise(requestAnimationFrame);
    const box = heroRef.current?.querySelector(`[data-pic="${readTheme()}"]`);
    const [wet, dry] = box ? [...box.querySelectorAll("img")] : [];
    if (!wet || !dry || !revealRef.current) return setDryShown(next === "dry");
    setRevealing(true);
    try {
      await revealFlood(revealRef.current, dry, wet, next === "flood", () => run === now.current.run);
    } catch {}
    if (run !== now.current.run) return;
    setDryShown(next === "dry");
    requestAnimationFrame(() => run === now.current.run && setRevealing(false));
  }

  useIntro(heroRef, lang, {
    start: () => {
      now.current.day = "dry";
      setDay("dry");
      setDryShown(true);
      setWantDry(true);
    },
    grow: () => switchDay("flood"),
  });
  const t = copy[lang];

  // React's development remount clears the attribute set by the head script.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = savedTheme();
  }, []);

  function chooseTheme(next: Theme) {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
  }

  // the colour switch and the language button: in the bar, and again inside the phone menu
  const tools = (
    <>
      <div className={s.mode} role="group" aria-label={t.colour}>
        <button type="button" aria-label={t.light} aria-pressed={theme === "light"} onClick={() => chooseTheme("light")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4.6" fill="currentColor" />
            <path
              d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3 7 7M17 17l1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <button type="button" aria-label={t.dark} aria-pressed={theme === "dark"} onClick={() => chooseTheme("dark")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 14.8A8.6 8.6 0 0 1 9.2 4 8.6 8.6 0 1 0 20 14.8Z" fill="currentColor" />
          </svg>
        </button>
      </div>
      <button
        type="button"
        className={s.lang}
        lang={lang === "en" ? "bn" : "en"}
        onClick={() => setLang(lang === "en" ? "bn" : "en")}
      >
        {lang === "en" ? "বাংলা" : "English"}
      </button>
    </>
  );

  const nav = t.nav.map((label, i) => (
    <a key={links[i]} href={links[i]}>
      {label}
    </a>
  ));

  return (
    <>
      <header className={s.header} data-header>
        <a className={s.brand} href="#">
          <span className={s.mark} data-mark aria-hidden="true" />
          FloodShield
        </a>
        <nav className={s.nav}>{nav}</nav>
        {tools}
        <button type="button" className={s.burger} popoverTarget="menu" aria-label={t.menu}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 7h18M3 12h18M3 17h18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
        <nav
          id="menu"
          popover="auto"
          className={s.menu}
          onClick={(e) => e.target instanceof HTMLAnchorElement && e.currentTarget.hidePopover()}
        >
          {nav}
          <div className={s.menuTools}>{tools}</div>
        </nav>
      </header>
    {/* the scroll scene: the hero plus what follows it, pinned together on desktop (navbar stays outside) */}
    <div data-scene-root>
    <section ref={heroRef} className={s.hero} lang={lang} data-live={live} data-hero suppressHydrationWarning>
      <div className={s.quiltEdge} data-quilt-edge aria-hidden="true" />
      <div className={s.mapLayer} data-map-layer>
      <div className={s.stage}>
        {(["light", "dark"] as const).map((mode) => (
          <div key={mode} className={s[mode]} data-pic={mode}>
            <MapPicture theme={mode} day="flood" alt={t.map} className={s.map} />
            <MapPicture
              theme={mode}
              day="dry"
              alt=""
              className={`${s.map} ${s.dry} ${wantDry ? s.want : ""} ${dryShown ? s.shown : ""}`}
            />
          </div>
        ))}
        <canvas ref={revealRef} className={s.reveal} data-on={revealing} aria-hidden="true" />
      </div>
      <div ref={liveHost} className={s.live} aria-hidden="true" />
      <div className={s.haze} />
      <div className={s.shade} />
      </div>
      <div className={s.quiltRim} data-quilt-rim aria-hidden="true" />

      <div className={s.hint} data-show={canDrag} aria-hidden="true">
        <svg viewBox="0 0 48 32" className={s.hintHand}>
          <g className={s.hintCursor}>
            <path
              d="M18 4.2a2.2 2.2 0 0 1 4.4 0V13a2.2 2.2 0 0 1 4.4 0v1a2.2 2.2 0 0 1 4.4 0v1.5a2.2 2.2 0 0 1 4.4 0V21a7 7 0 0 1-7 7h-4.2a6.5 6.5 0 0 1-4.8-2.1l-5.9-6.4a2.4 2.4 0 0 1 3.5-3.3l.8.8Z"
              fill="#fff"
              stroke="#fff"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>

      <div className={s.pins}>
        {plots.map((p, i) => (
          <button
            key={i}
            type="button"
            className={s.pin}
            data-pin={i}
            aria-expanded={open === i}
            aria-label={`${t.plots[i]} ${day === "flood" ? t.paid : t.notPaid}`}
            onClick={() => setOpen(open === i ? -1 : i)}
            style={
              Object.fromEntries(["wx", "wy", "mx", "my", "tx", "ty"].map((k, j) => [`--${k}`, p.at[j]])) as CSSProperties
            }
          >
            <span className={s.card}>
              {t.plots[i]}
              <b>{day === "flood" ? t.paid : t.notPaid}</b>
            </span>
          </button>
        ))}
      </div>



      <div className={s.copy} data-hero-copy>
        <h1>{t.title}</h1>
        <p data-intro-rest>{t.text}</p>
        <div className={s.actions} data-intro-rest>
          <a className={s.button} href="#demo">
            {t.demo}
          </a>
          <a className={s.plain} href="#how-it-works">
            {t.how}
          </a>
        </div>
      </div>

      <div className={s.foot}>
        <div
          data-intro-rest
          className={s.time}
          role="group"
          aria-label={t.dates}
          onPointerEnter={() => {
            setWantDry(true);
            preloadOrderMap();
          }}
          onFocus={() => {
            setWantDry(true);
            preloadOrderMap();
          }}
        >
          {(["dry", "flood"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              onClick={() => switchDay(d)}
            >
              {t[d]}
            </button>
          ))}
        </div>
        <p className={s.note} data-intro-rest>
          {t.credit}
        </p>
      </div>
    </section>
    {children}
    </div>
    </>
  );
}
