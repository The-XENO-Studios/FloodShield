"use client";

import { useLang } from "@/lib/use-lang";
import s from "./quilt.module.css";

// "Many plots, one quilt": a village woman stitches the map into a kantha.
// On desktop the hero map itself travels into her lap (see scroll-story.tsx);
// elsewhere a still quilt waits in her lap.
const copy = {
  en: {
    tag: "How the cover pays for itself",
    title: "Many plots, one quilt.",
    text: "A nakshi kantha joins many small pieces of cloth into one strong quilt. Flood cover works the same way: every farmer pays a small premium inside the loan, and together it pays whoever the water reaches.",
    list: [
      "Every insured plot adds one small patch.",
      "Only plots under water are paid, so the cost stays low for everyone.",
      "A licensed insurer holds the quilt, and reinsurance backs it in the worst years.",
    ],
    art: "A village woman sitting on a jute mat, stitching a round quilt made from the map of Feni.",
  },
  bn: {
    tag: "সুরক্ষার খরচ কীভাবে মেটে",
    title: "অনেক জমি, এক কাঁথা।",
    text: "নকশি কাঁথায় অনেক ছোট কাপড়ের টুকরো জুড়ে একটি মজবুত কাঁথা হয়। বন্যা-সুরক্ষাও তেমনই: প্রত্যেক কৃষক ঋণের মধ্যেই সামান্য প্রিমিয়াম দেন, আর সবার টাকা মিলে পানিতে যার ক্ষতি হয়, তাকে দেওয়া হয়।",
    list: [
      "প্রতিটি বিমাকৃত জমি কাঁথায় একটি ছোট টুকরো যোগ করে।",
      "শুধু পানির নিচে থাকা জমিই টাকা পায়, তাই সবার খরচ কম থাকে।",
      "লাইসেন্সধারী বিমা কোম্পানি কাঁথাটি ধরে রাখে, আর সবচেয়ে খারাপ বছরে পুনর্বিমা পাশে থাকে।",
    ],
    art: "পাটের মাদুরে বসে একজন গ্রামের নারী ফেনীর মানচিত্র দিয়ে তৈরি একটি গোল কাঁথা সেলাই করছেন।",
  },
};

export function QuiltStory() {
  const [lang] = useLang();
  const t = copy[lang];
  return (
    <section className={s.quilt} id="quilt" lang={lang} data-quilt>
      <div className={s.bg} data-slide />
      <div className={s.inner}>
        <div className={s.text} data-slide>
          <div data-quilt-words>
            <span className={s.tag}>{t.tag}</span>
            <h2>{t.title}</h2>
            <p>{t.text}</p>
            <ul>
              {t.list.map((li) => (
                <li key={li}>{li}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className={s.art} role="img" aria-label={t.art}>
          {/* her body and the place in her lap where the quilt rests */}
          <svg className={s.back} viewBox="0 0 480 440" data-slide data-woman aria-hidden="true">
            <defs>
              <pattern id="fs-quilt-light" patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href="/map/wide-light-flood-1280.webp" x="-0.55" y="-0.9" width="2.4" height="2.4" preserveAspectRatio="xMidYMid slice" />
              </pattern>
              <pattern id="fs-quilt-dark" patternContentUnits="objectBoundingBox" width="1" height="1">
                <image href="/map/wide-dark-flood-1280.webp" x="-0.55" y="-0.9" width="2.4" height="2.4" preserveAspectRatio="xMidYMid slice" />
              </pattern>
            </defs>
            <ellipse cx="240" cy="396" rx="222" ry="34" className={s.mat} />
            <g stroke="#b8893d" strokeWidth="3" strokeDasharray="10 8" strokeLinecap="round" opacity=".7">
              <path d="M44 396h392M74 383h332M74 409h332" />
            </g>
            <path d="M190 120c0-44 24-70 52-70s52 26 52 70c0 20 6 40 18 58l-6 24-124 0-6-24c10-18 14-38 14-58z" fill="#7a1f3d" />
            <path d="M176 190c-26 10-40 50-44 110l-4 46h224l-4-46c-4-60-18-100-44-110-20-8-40-10-64-10s-44 2-64 10z" fill="#c22f45" />
            <path d="M296 186c10 34-8 74-60 104l-58 30-10-18 58-32c42-24 58-54 52-82z" fill="#7a1f3d" />
            <path d="M302 186c10 36-10 78-64 110l-60 32" fill="none" stroke="#f3b229" strokeWidth="6" strokeLinecap="round" />
            <path d="M227 164h26v24c-8 6-18 6-26 0z" fill="#9c5f39" />
            <g transform="rotate(10 240 126)">
              <ellipse cx="240" cy="128" rx="31" ry="35" fill="#b5754a" />
              <path d="M211 116c4-20 16-30 29-30s25 10 29 30c-8-8-18-12-29-12s-21 4-29 12z" fill="#1f120d" />
              <path d="M223 129q6 5 12 0M246 129q6 5 12 0" fill="none" stroke="#3a1a12" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M234 148q7 4 14 0" fill="none" stroke="#3a1a12" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="250" cy="141" r="3" fill="none" stroke="#f3b229" strokeWidth="1.8" />
              <path d="M203 124c0-34 16-56 37-56s37 22 37 56c-6-24-20-38-37-38s-31 14-37 38z" fill="#7a1f3d" />
              <path d="M205 118c3-28 17-46 35-46s32 18 35 46" fill="none" stroke="#f3b229" strokeWidth="5" strokeLinecap="round" />
            </g>
            <path d="M58 382c12-56 80-82 182-82s170 26 182 82c-52 16-114 24-182 24s-130-8-182-24z" fill="#a8213a" />
            <path d="M58 382c52 16 114 24 182 24s130-8 182-24" fill="none" stroke="#f3b229" strokeWidth="7" />
            <path d="M68 371c50 15 108 22 172 22s122-7 172-22" fill="none" stroke="#fff4e2" strokeWidth="2.5" strokeDasharray="7 6" />
            <path d="M356 388c16-4 34 0 40 8-12 6-34 7-46 2z" fill="#9c5f39" />
            {/* the still quilt in her lap (phones, reduced motion); on desktop the hero map lands here instead */}
            <g data-lap-quilt>
              <ellipse cx="240" cy="331" rx="118" ry="36" className={s.edgeDark} />
              <ellipse cx="240" cy="325" rx="118" ry="36" className={s.edgeLight} />
              <ellipse cx="240" cy="319" rx="118" ry="36" className={s.quiltTop} />
              <ellipse cx="240" cy="319" rx="109" ry="31" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="6 5" opacity=".9" />
            </g>
            <ellipse data-lap-spot cx="240" cy="319" rx="118" ry="36" fill="none" />
          </svg>

          {/* her hands, the needle and the red thread, above the quilt */}
          <svg className={s.front} viewBox="0 0 480 440" data-slide aria-hidden="true">
            <ellipse data-rim-stitch cx="240" cy="319" rx="113" ry="33" fill="none" stroke="#d0103a" strokeWidth="2.6" strokeDasharray="7 5" />
            <path d="M146 250q-12 40 14 68" fill="none" stroke="#b5754a" strokeWidth="22" strokeLinecap="round" />
            <path d="M150 300l-10 12M155 304l-10 12" stroke="#f3b229" strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="166" cy="322" rx="16" ry="11" fill="#b5754a" />
            <g className={s.sewing}>
              <path d="M336 246q18 34-10 56" fill="none" stroke="#b5754a" strokeWidth="22" strokeLinecap="round" />
              <path d="M340 282l12 7M337 288l12 7" stroke="#2c8a6d" strokeWidth="3.5" strokeLinecap="round" />
              <ellipse cx="320" cy="302" rx="15" ry="11" fill="#b5754a" transform="rotate(-30 320 302)" />
              <path d="M318 300l26-48" stroke="#d7dbe4" strokeWidth="3.2" strokeLinecap="round" />
            </g>
            <path data-thread pathLength={1} d="M344 252c14-30 38-34 44-14 8 28-34 58-96 84" fill="none" stroke="#d0103a" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </section>
  );
}
