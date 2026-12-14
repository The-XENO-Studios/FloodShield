"use client";

import Image from "next/image";
import { useLang } from "@/lib/use-lang";
import { copy } from "./copy";
import { FloodDemo } from "./flood-demo";
import { RuleTable } from "./rule-table";
import s from "./sections.module.css";

const cx = (...c: string[]) => c.join(" ");

const factSources = [
  ["The Business Standard", "https://www.tbsnews.net/bangladesh/tk3346cr-crops-ravaged-floods-930461", cx(s.p1)],
  ["The Daily Star", "https://www.thedailystar.net/node/2178231", cx(s.down, s.p3)],
  ["IWMI", "https://www.iwmi.org/success-stories/how-hi-tech-insurance-is-helping-farmers-survive-floods", cx(s.p5)],
];

export function Problem() {
  const [lang] = useLang();
  const t = copy[lang].problem;
  return (
    <section className={cx(s.section, s.panel)} id="problem" lang={lang} data-panel>
      <div className={s.panelSeam} data-panel-seam aria-hidden="true" />
      <div className={cx(s.wrap, s.problem)}>
        <div>
          <h2>{t.title}</h2>
          <p className={s.lead}>{t.lead}</p>
        </div>
        <div className={s.ledger}>
          {t.facts.map((f, i) => {
            const [source, url, look] = factSources[i];
            return (
              <div key={source} className={cx(s.fact, s.patch, s.rows, look)} data-fact>
                <b>
                  {f.big}
                  {f.small && <small>{f.small}</small>}
                </b>
                <p>
                  {f.text}
                  <br />
                  <a className={s.src} href={url} lang="en">
                    {source}
                  </a>
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const icons = [
  <>
    <rect className={s.ink} x="20" y="10" width="44" height="58" rx="4" />
    <path className={cx(s.ink, s.dash)} d="M29 26h26M29 36h26M29 46h14" />
    <path className={s.ink} d="M58 52l13 5v10c0 8-6 13-13 16-7-3-13-8-13-16V57z" fill="rgb(var(--bg))" />
    <path className={s.ink} d="M52 66l4 4 8-9" />
  </>,
  <>
    <path className={s.ink} d="M8 24l22-8 30 8 22-8v52l-22 8-30-8-22 8z" />
    <path className={cx(s.ink, s.dash)} d="M27 34l26-5 12 18-20 14-20-9z" />
    <circle cx="44" cy="44" r="4" fill="var(--heading)" />
  </>,
  <>
    <rect className={s.ink} x="32" y="12" width="16" height="16" rx="2" transform="rotate(30 40 20)" />
    <path className={s.ink} d="M18 6l10 6M52 28l10 6M20 14H10M70 34h-8" />
    <path className={cx(s.ink, s.dash)} d="M34 40c-6 8-8 18-6 28M46 42c2 9 2 18-2 26" />
    <path className={s.water} d="M14 70c10-5 20 4 31-1s21-5 31 0v12H14z" />
  </>,
  <>
    <circle className={s.ink} cx="20" cy="45" r="11" />
    <path className={s.ink} d="M31 45h14M45 45l14-18M45 45l14 18M58 16h22v13H58zM61 16l8-6 8 6M15 45h10M20 40v10" />
    <rect className={s.ink} x="61" y="55" width="16" height="26" rx="3" />
    <path className={cx(s.ink, s.dash)} d="M66 74h6" />
  </>,
];

export function HowItWorks() {
  const [lang] = useLang();
  const t = copy[lang].how;
  return (
    <section className={s.section} id="how-it-works" lang={lang}>
      <div className={s.wrap}>
        <h2>{t.title}</h2>
        <ol className={s.steps}>
          {t.steps.map(([title, text], i) => (
            <li key={i} className={s.step} data-step>
              <svg viewBox="0 0 90 90" aria-hidden="true">
                {icons[i]}
              </svg>
              <span className={s.stepNo}>
                {t.step} {lang === "bn" ? "১২৩৪"[i] : i + 1}
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>

        <div className={s.pixels}>
          <div className={s.pix}>
            <figure>
              <svg viewBox="0 0 250 250" aria-hidden="true">
                <defs>
                  <pattern id="fs-farms" width="50" height="42" patternUnits="userSpaceOnUse">
                    <path d="M2 2h46v38H2z" fill="none" stroke="var(--seam-stitch)" strokeWidth="2" strokeDasharray="6 5" opacity=".6" />
                  </pattern>
                </defs>
                <rect width="250" height="250" fill="var(--p3)" />
                <rect width="250" height="250" fill="url(#fs-farms)" />
                <rect x="2" y="2" width="246" height="246" fill="var(--flood)" opacity=".42" stroke="var(--flood)" strokeWidth="4" />
              </svg>
              <figcaption>
                {t.old[0]}
                <br />
                {t.old[1]}
              </figcaption>
            </figure>
            <figure>
              <svg viewBox="0 0 250 250" aria-hidden="true">
                <defs>
                  <pattern id="fs-px" width="10" height="10" patternUnits="userSpaceOnUse">
                    <path d="M10 0V10H0" fill="none" stroke="var(--flood)" strokeWidth=".7" opacity=".5" />
                  </pattern>
                  <clipPath id="fs-wet">
                    <path d="M0 120c40-30 70 10 110-10s60-60 140-30v170H0z" />
                  </clipPath>
                </defs>
                <rect width="250" height="250" fill="var(--p3)" />
                <rect width="250" height="250" fill="url(#fs-farms)" />
                <g clipPath="url(#fs-wet)">
                  <rect width="250" height="250" fill="var(--flood)" opacity=".75" />
                </g>
                <rect width="250" height="250" fill="url(#fs-px)" />
                <path d="M52 86h46v38H52z" fill="none" stroke="#fff" strokeWidth="3.5" />
              </svg>
              <figcaption>
                {t.sharp[0]}
                <br />
                {t.sharp[1]}
              </figcaption>
            </figure>
          </div>
          <div>
            <h3>{t.pixTitle}</h3>
            <ul className={s.dashes}>
              {t.pixList.map((li) => (
                <li key={li}>{li}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Demo() {
  const [lang] = useLang();
  const t = copy[lang].demo;
  return (
    <section className={cx(s.section, s.demo)} id="demo" lang={lang}>
      <div className={s.wrap}>
        <div className={s.demoTop}>
          <div>
            <h2>{t.title}</h2>
            <p className={s.lead}>{t.lead}</p>
          </div>
          <span className={s.tag}>{t.tag}</span>
        </div>
        <FloodDemo lang={lang} />
      </div>
    </section>
  );
}

export function Partners() {
  const [lang] = useLang();
  const t = copy[lang].partners;
  return (
    <section className={s.section} id="banks" lang={lang}>
      <div className={s.wrap}>
        <h2>{t.title}</h2>
        <p className={s.lead}>{t.lead}</p>
        <div className={s.two}>
          <div className={cx(s.card, s.patch, s.rows, s.p1)}>
            <p className={s.for}>{t.banks.who}</p>
            <h3>{t.banks.title}</h3>
            <ul className={s.dashes}>
              {t.banks.list.map((li, i) => (
                <li key={li}>
                  {li}
                  {i === 1 && (
                    <>
                      {" "}
                      <a className={s.src} style={{ margin: 0 }} lang="en" href="https://new.intellinews.com/articles/bangladesh-bank-raises-agricultural-loan-target-for-fy27-462002">
                        IntelliNews
                      </a>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className={s.ticket}>
              <div className={s.ticketHead}>
                <span>{t.banks.ticket}</span>
                <span className={cx(s.tag, s.tagSmall)}>{t.banks.tag}</span>
              </div>
              <div className={s.loans}>
                {t.banks.stats.map(([n, label]) => (
                  <div key={label}>
                    <b>{n}</b>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className={cx(s.card, s.patch, s.rows, s.down, s.p5)} id="insurers">
            <p className={s.for}>{t.insurers.who}</p>
            <h3>{t.insurers.title}</h3>
            <ul className={s.dashes}>
              {t.insurers.list.map((li) => (
                <li key={li}>{li}</li>
              ))}
            </ul>
            <div className={s.ticket}>
              <div className={s.ticketHead}>
                <span>{t.insurers.ticket}</span>
                <span className={cx(s.tag, s.tagSmall)}>{t.insurers.tag}</span>
              </div>
              <RuleTable lang={lang} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const goalLooks = [s.p2, s.p3, s.p4, s.p5];

export function Impact() {
  const [lang] = useLang();
  const t = copy[lang].impact;
  return (
    <section className={s.section} id="impact" lang={lang}>
      <div className={cx(s.wrap, s.sdg)}>
        <div>
          <h2>{t.title}</h2>
          <div className={s.goals}>
            {t.goals.map(([n, text], i) => (
              <div key={i} className={i === 0 ? cx(s.goal, s.mainGoal, s.patch, s.rows, goalLooks[i]) : cx(s.goal, s.patch, goalLooks[i])}
                data-goal
              >
                <b>{n}</b>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
        <div className={s.measure}>
          <h3>{t.measureTitle}</h3>
          <ol>
            {t.measure.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ol>
          <p className={s.note}>{t.note}</p>
        </div>
      </div>
    </section>
  );
}

// in the same order as copy.footer.links: pitch video, source code, pitch deck
const links = [
  "https://youtu.be/FBsnlLQYRI0",
  "https://github.com/The-XENO-Studios/FloodShield",
  "https://drive.google.com/file/d/1Cx2sakkRWRb5ynT3lLJPof9S_-VpZ7mX/view?usp=sharing",
];

export function Footer() {
  const [lang] = useLang();
  const t = copy[lang].footer;
  return (
    <footer className={s.footer} lang={lang}>
      <div className={cx(s.wrap, s.footerGrid)}>
        <div>
          <div className={s.brand} lang="en">
            <Image src="/badge.svg" alt="" width={52} height={52} />
            FloodShield
          </div>
          <p style={{ marginTop: 18, maxWidth: "24em" }}>{t.made}</p>
        </div>
        <div>
          <h3>{t.team}</h3>
          <ul lang="en">
            <li>Wasef Rahman Swapnil, BUET</li>
            <li>MD. Tahmid Hossain, DU</li>
          </ul>
        </div>
        <div>
          <h3>{t.more}</h3>
          <ul>
            {t.links.map((label, i) => (
              <li key={label}>
                <a href={links[i]} target="_blank" rel="noopener noreferrer">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className={s.fine}>
          <span>{t.credit}</span>
          <span>{t.demo}</span>
        </div>
      </div>
    </footer>
  );
}

export function Seam() {
  return <hr className={s.seam} />;
}
