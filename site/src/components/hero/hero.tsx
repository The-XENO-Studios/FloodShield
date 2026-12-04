"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { copy, type Lang } from "./copy";
import s from "./hero.module.css";
import { srcSet, views, type Day, type Theme } from "./map-images";
import { useLiveMap } from "./use-live-map";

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

export function Hero() {
  const [lang, setLang] = useState<Lang>("en");
  const [day, setDay] = useState<Day>("flood");
  const [wantDry, setWantDry] = useState(false);
  const [open, setOpen] = useState(0);
  const theme = useSyncExternalStore<Theme>(watchTheme, readTheme, () => "light");
  const liveHost = useRef<HTMLDivElement>(null);
  const live = useLiveMap(liveHost, theme, day, ground);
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

  const nav = t.nav.map((label, i) => (
    <a key={links[i]} href={links[i]}>
      {label}
    </a>
  ));

  return (
    <section className={s.hero} lang={lang} data-live={live}>
      <div className={s.stage}>
        {(["light", "dark"] as const).map((mode) => (
          <div key={mode} className={s[mode]}>
            <MapPicture theme={mode} day="flood" alt={t.map} className={s.map} />
            {wantDry && (
              <MapPicture theme={mode} day="dry" alt="" className={`${s.map} ${s.dry} ${day === "dry" ? s.shown : ""}`} />
            )}
          </div>
        ))}
      </div>
      <div ref={liveHost} className={s.live} aria-hidden="true" />
      <div className={s.haze} />
      <div className={s.shade} />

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

      <header className={s.header}>
        <a className={s.brand} href="#">
          FloodShield
        </a>
        <nav className={s.nav}>{nav}</nav>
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
        </nav>
      </header>

      <div className={s.copy}>
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <div className={s.actions}>
          <a className={s.button} href="#demo">
            {t.demo}
          </a>
          <a className={s.plain} href="#how-it-works">
            {t.how}
          </a>
        </div>
      </div>

      <div className={s.foot}>
        <div className={s.time} role="group" aria-label={t.dates} onPointerEnter={() => setWantDry(true)}>
          {(["dry", "flood"] as const).map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={day === d}
              onClick={() => {
                setWantDry(true);
                setDay(d);
              }}
            >
              {t[d]}
            </button>
          ))}
        </div>
        <p className={s.note}>{t.credit}</p>
      </div>
    </section>
  );
}
