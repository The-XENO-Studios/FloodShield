"use client";

import gsap from "gsap";
import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Lang } from "@/lib/use-lang";
import { copy, num, taka } from "./copy";
import { RuleTable } from "./rule-table";
import s from "./sections.module.css";

// Demo data only. The radar pictures are real; these plots, people and amounts are not.
const plots = [
  {
    id: "rahima",
    wet: 80,
    days: 6,
    paid: 20000,
    bank: 8000,
    installments: 2,
    sms: "আপনার জমি ৬ দিন পানির নিচে ছিল। ফ্লাডশিল্ড আপনার বিকাশে ৳১২,০০০ পাঠিয়েছে। ব্যাংকের ২টি কিস্তি (৳৮,০০০) পরিশোধ হয়েছে।",
    shape: "M810 455l140-12 22 125-150 14z",
    label: [885, 432],
  },
  {
    id: "karim",
    wet: 62,
    days: 4,
    paid: 7500,
    bank: 6000,
    installments: 2,
    sms: "আপনার জমির ৬২% ৪ দিন পানির নিচে ছিল। ফ্লাডশিল্ড আপনার বিকাশে ৳১,৫০০ পাঠিয়েছে। ব্যাংকের ২টি কিস্তি (৳৬,০০০) পরিশোধ হয়েছে।",
    shape: "M905 760l120-30 30 120-125 20z",
    label: [975, 718],
  },
  {
    id: "seven",
    wet: 4,
    days: 0,
    paid: 0,
    bank: 0,
    installments: 0,
    sms: "",
    shape: "M300 430l105-10 20 95-115 15z",
    label: [360, 408],
  },
] as const;

const tabIds = ["replay", "claims", "rules"] as const;

export function FloodDemo({ lang }: { lang: Lang }) {
  const t = copy[lang].demo;
  const [tab, setTab] = useState<(typeof tabIds)[number]>("replay");
  const [split, setSplit] = useState(42);
  const [pick, setPick] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const nudged = useRef(false);
  const plot = plots[pick];

  // The first time the radar comes into view, the divider sweeps right, then left, then settles,
  // so people see that it can be dragged. Touching the picture or the slider stops it at once.
  useEffect(() => {
    const el = box.current;
    if (!el || nudged.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let sweep: gsap.core.Timeline | undefined;
    const stop = () => {
      nudged.current = true;
      sweep?.kill();
      seen.disconnect();
    };
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        seen.disconnect();
        nudged.current = true;
        const at = { x: 42 };
        sweep = gsap
          .timeline({ delay: 0.35, defaults: { ease: "power2.inOut" }, onUpdate: () => setSplit(Math.round(at.x * 10) / 10) })
          .to(at, { x: 66, duration: 0.75 })
          .to(at, { x: 20, duration: 1.05 })
          .to(at, { x: 42, duration: 0.75 });
      },
      { threshold: 0.6 },
    );
    seen.observe(el);
    el.addEventListener("pointerdown", stop);
    el.addEventListener("keydown", stop);
    return () => {
      seen.disconnect();
      sweep?.kill();
      el.removeEventListener("pointerdown", stop);
      el.removeEventListener("keydown", stop);
    };
  }, [tab]);
  const words = t.plots[pick];

  const moveTo = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setSplit(Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))));
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    setSplit((v) => Math.min(100, Math.max(0, v + step)));
  };

  return (
    <div className={s.app}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        {/* dark radar pixels (water) become blue silk */}
        <filter id="fs-water" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0 0 0 0 .17  0 0 0 0 .25  0 0 0 0 .91  -1.6 -1.6 -1.6 0 1.55" result="w" />
          <feGaussianBlur in="w" stdDeviation="1.2" result="wb" />
          <feColorMatrix in="SourceGraphic" type="saturate" values="0" result="g" />
          <feComposite in="wb" in2="g" operator="over" />
        </filter>
      </svg>

      <div className={s.bar} role="tablist" aria-label={t.tabsLabel}>
        {tabIds.map((id, i) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {t.tabs[i]}
          </button>
        ))}
        <span className={s.where}>{t.where}</span>
      </div>

      {tab === "replay" && (
        <>
          <div className={s.body}>
            <div
              ref={box}
              className={s.radar}
              onPointerDown={(e) => {
                if ((e.target as Element).closest("g")) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                moveTo(e);
              }}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && moveTo(e)}
            >
              <Image src="/demo/radar-before.webp" alt={t.beforeAlt} fill sizes="(max-width: 900px) 100vw, 760px" />
              <Image
                src="/demo/radar-after.webp"
                alt={t.afterAlt}
                fill
                sizes="(max-width: 900px) 100vw, 760px"
                className={s.after}
                style={{ clipPath: `inset(0 0 0 ${split}%)` }}
              />
              <span className={s.when} style={{ left: 16 }}>
                {t.before}
              </span>
              <span className={s.when} style={{ right: 16 }}>
                {t.after}
              </span>
              <svg className={s.plots} viewBox="0 0 1400 1081" preserveAspectRatio="xMidYMid slice">
                {plots.map((p, i) => (
                  <g
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={pick === i}
                    aria-label={`${t.open}: ${t.plots[i].name}`}
                    className={p.paid ? undefined : s.dryPlot}
                    onClick={() => setPick(i)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setPick(i))}
                  >
                    <path d={p.shape} />
                    <text x={p.label[0]} y={p.label[1]} textAnchor="middle">
                      {p.paid ? t.plots[i].name : `${t.plots[i].name}, ${t.dry}`}
                    </text>
                  </g>
                ))}
              </svg>
              <div
                className={s.handle}
                style={{ left: `${split}%` }}
                role="slider"
                tabIndex={0}
                aria-label={t.slider}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(split)}
                onKeyDown={keys}
              >
                <span>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="#2c2c2c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              </div>
            </div>

            <div className={s.side} aria-live="polite">
              <div>
                <h3>{words.name}</h3>
                <p className={s.meta}>{words.about}</p>
              </div>
              <div className={s.checks}>
                <div className={s.check}>
                  <b>{num(lang, plot.wet)}%</b>
                  {t.wet}
                </div>
                <div className={s.check}>
                  <b>{plot.days ? t.daysN(num(lang, plot.days)) : t.none}</b>
                  {plot.days ? t.daysAgree : t.noDays}
                </div>
              </div>
              <div className={plot.paid ? s.rule : `${s.rule} ${s.no}`}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  {plot.paid ? (
                    <>
                      <circle cx="12" cy="12" r="10" fill="var(--t2)" />
                      <path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                    </>
                  ) : (
                    <>
                      <circle cx="12" cy="12" r="10" fill="var(--soft)" />
                      <path d="M7.5 12h9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
                    </>
                  )}
                </svg>
                {words.rule}
              </div>
              {plot.paid > 0 && (
                <>
                  <div>
                    <div className={s.total}>
                      <span>{t.paid}</span>
                      <b>{taka(lang, plot.paid)}</b>
                    </div>
                    <div className={s.splitbar}>
                      <span className={s.toBank} style={{ flex: plot.bank }}>
                        {taka(lang, plot.bank)}
                      </span>
                      <span className={s.toFarmer} style={{ flex: plot.paid - plot.bank }}>
                        {taka(lang, plot.paid - plot.bank)}
                      </span>
                    </div>
                    <div className={s.legend}>
                      <span>{t.toBank(num(lang, plot.installments))}</span>
                      <span>{t.toFarmer(words.of)}</span>
                    </div>
                  </div>
                  <div className={s.phone}>
                    <svg viewBox="0 0 34 34" aria-hidden="true">
                      <rect x="8" y="2" width="18" height="30" rx="4" fill="none" stroke="var(--ink)" strokeWidth="2" />
                      <path d="M14 27h6" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                    <div>
                      <div className={s.who}>{t.sms(words.farmer)}</div>
                      <div className={s.bubble} lang="bn">
                        {plot.sms}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className={s.dates}>
            <button type="button" aria-pressed={split >= 100} onClick={() => setSplit(100)}>
              {t.d16}
            </button>
            <div className={s.track} aria-hidden="true">
              <i style={{ left: `${100 - split}%` }} />
            </div>
            <button type="button" aria-pressed={split <= 0} onClick={() => setSplit(0)}>
              {t.d28}
            </button>
          </div>
        </>
      )}

      {tab === "claims" && (
        <div className={s.panelTable}>
          <h3>{t.claimsTitle}</h3>
          <table className={s.table}>
            <thead>
              <tr>
                {t.cols.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plots.map((p, i) => (
                <tr key={p.id}>
                  <td>
                    <b>{t.plots[i].name}</b>
                  </td>
                  <td>{num(lang, p.wet)}%</td>
                  <td>{p.days ? num(lang, p.days) : t.none}</td>
                  <td>{p.paid ? taka(lang, p.paid) : t.noPayout}</td>
                  <td>{p.paid ? taka(lang, p.bank) : t.none}</td>
                  <td>{p.paid ? taka(lang, p.paid - p.bank) : t.none}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "rules" && (
        <div className={s.panelTable}>
          <h3>{t.rulesTitle}</h3>
          <RuleTable lang={lang} />
          <p className={s.note}>{t.rulesNote}</p>
        </div>
      )}
    </div>
  );
}
