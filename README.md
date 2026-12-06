<div align="center">

<img src="site/public/badge.svg" alt="FloodShield logo" width="96">

# FloodShield

**When the field floods, the farmer gets paid.**

<a href="https://nextjs.org" title="Next.js"><img src="https://cdn.simpleicons.org/nextdotjs/000000/ffffff" alt="Next.js" height="22"></a>&nbsp;&nbsp;
<a href="https://react.dev" title="React"><img src="https://cdn.simpleicons.org/react" alt="React" height="22"></a>&nbsp;&nbsp;
<a href="https://www.typescriptlang.org" title="TypeScript"><img src="https://cdn.simpleicons.org/typescript" alt="TypeScript" height="22"></a>&nbsp;&nbsp;
<a href="https://threejs.org" title="three.js"><img src="https://cdn.simpleicons.org/threedotjs/000000/ffffff" alt="three.js" height="22"></a>&nbsp;&nbsp;
<a href="https://gsap.com" title="GSAP"><img src="https://cdn.simpleicons.org/gsap" alt="GSAP" height="22"></a>&nbsp;&nbsp;
<a href="https://tailwindcss.com" title="Tailwind CSS"><img src="https://cdn.simpleicons.org/tailwindcss" alt="Tailwind CSS" height="22"></a>

Satellite-checked flood cover that comes with a farm loan. When radar shows a farmer's plot under water long enough, the payout starts by itself: the bank gets the next installments, and the rest goes to the farmer's bKash.

**Team SilkSong** · Aethermind 2026 · Track 2.1 Agriculture · SDG target 1.5

[Live demo](#links) · [Pitch video](#links) · [Pitch deck](#links)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.webp">
  <img src="docs/hero-light.webp" alt="FloodShield website: a 3D map of Feni stitched like a nakshi kantha quilt, with the August 2024 flood in blue" width="100%">
</picture>

</div>

> [!NOTE]
> **This is the Round 1 static mockup.** It is a frontend only, with demo data. Under the competition rules, this repository holds only the mockup and documentation until **11 December 2026, 12:00 PM**: no backend, database, outside API calls or AI/ML model code. The radar pictures and the flood outline are real, but they are ready-made image files. Plots, farmer names and money amounts are examples, and they are marked "Demo data" on the site.

---

## The problem

Most small farmers in Bangladesh borrow to plant. When a flood drowns the field the crop is lost, but the loan installments keep coming.

|                         |                                                                                                                                                                                                                                           |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **৳3,346 crore**        | of crops lost to floods across 23 districts, affecting more than 14.14 lakh farmers, in one Ministry of Agriculture assessment. _([The Business Standard](https://www.tbsnews.net/bangladesh/tk3346cr-crops-ravaged-floods-930461))_      |
| **30,000 of 1.2 crore** | small farmers have ever joined a weather-index crop insurance pilot, and those pilots needed about a 50% subsidy. _([The Daily Star](https://www.thedailystar.net/node/2178231))_                                                         |
| **250 m**               | was the width of one satellite pixel in the last flood insurance pilot (Gaibandha, 2019), so one pixel covered many small farms. _([IWMI](https://www.iwmi.org/success-stories/how-hi-tech-insurance-is-helping-farmers-survive-floods))_ |

## How FloodShield works

1. **Cover comes with the loan.** A farmer takes a farm loan and flood cover is added. The small premium is paid inside the loan.
2. **The plot goes on the map.** A field officer draws the plot's outline and notes the crop and planting date.
3. **Radar checks the field.** Sentinel-1 radar passes every few days and sees through monsoon cloud, at about 10 m per pixel. The system measures how much of the plot is under _new_ water, and for how many days in a row.
4. **The payout splits itself.** When the rule is met, the claim opens on its own. The bank receives the next installments, the rest goes to the farmer's bKash, and the farmer gets an SMS in Bangla.

Fairness checks: only new water counts (rice fields hold some water on purpose), flood days count only when two radar passes in a row agree, and any farmer can appeal with a photo within 7 days. FloodShield is the technology layer; a licensed insurer carries the risk.

## What the mockup shows

| Section                      | What you can do                                                                                                                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hero**                     | A 3D map of Feni, stitched like a nakshi kantha quilt, built from real OpenStreetMap buildings, roads and rivers. Switch between 16 and 28 August 2024 to watch the real flood spread. On desktop, drag to move the map and right-drag to turn it. |
| **The problem**              | Three facts, each with its source.                                                                                                                                                                                                                 |
| **How it works**             | The four steps, and why 10 m radar pixels can judge one farmer's plot.                                                                                                                                                                             |
| **Demo**                     | Real Sentinel-1 radar of Feni before and during the flood, with a drag slider. Open a plot to see its claim, the payout split and the Bangla SMS. Tabs show all claims and the payout rules.                                                       |
| **For banks / For insurers** | What each partner gets, with an example payout-rule table.                                                                                                                                                                                         |
| **SDG impact**               | Target 1.5, plus 2.3, 8.10 and 13.1, and what we will measure. No results are claimed yet.                                                                                                                                                         |

Also: light and night themes, a full **Bangla / English** switch, layouts for phones, tablets and desktops, and support for reduced motion and keyboard use.

## Run it locally

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
cd site
npm install
npm run dev
```

Then open <http://localhost:3000>. For a production build, run `npm run build` and then `npm start`.

## Repository layout

```
site/              The website (Next.js). This is what gets deployed.
  src/app/           Page, layout and global styles
  src/components/    Hero (map pictures, 3D map, opening animation) and the other sections
  public/map/        Ready-made map pictures and map data
  public/demo/       Sentinel-1 radar pictures for the demo
src/               Design source for the 3D map pictures (three.js scenes)
hero-designs/      Design drafts and renders made while choosing the look
section-designs/   Design page for the sections below the hero
assets/            Radar pictures, flood outline and logo used by the designs
*.mjs              Small scripts that render the map pictures, pack images and trim fonts
```

## AI tools, outside services, data and libraries (rule 7.2)

### AI tools

| Tool                   | What it was used for                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Claude** (Anthropic) | Partial writing: Partial website code, the 3D map scenes, page text and Bangla translation, and the code that drew the video's animation, music and sound effects. |
| **ElevenLabs**         | The pitch video's voiceover.                                                                                                                                       |

**AI-generated media is labelled where it appears.** The pitch video's ink-wash scenes carry the label "Animation Made With AI". No pictures on the website are AI-generated: the map is drawn by our own code from OpenStreetMap data, and the radar pictures are real satellite data.

### Outside services and data

The website makes **no outside API calls**. Every file it needs is served from this repository.

| Source                                                                                                                                      | Used for                                                                                                        | Terms                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [OpenStreetMap](https://www.openstreetmap.org/copyright)                                                                                    | Buildings, roads, rivers and ponds of Feni, saved as a static file                                              | © OpenStreetMap contributors, ODbL                             |
| [Copernicus Sentinel-1](https://sentinels.copernicus.eu/), through [Microsoft Planetary Computer](https://planetarycomputer.microsoft.com/) | Radar pictures of Feni on 16 and 28 August 2024, and the flood outline made from them with a simple change test | Contains modified Copernicus Sentinel data 2024, free and open |
| The Business Standard, The Daily Star, IWMI, IntelliNews                                                                                    | Facts quoted on the site (linked next to each fact)                                                             | Cited sources                                                  |

### Open-source libraries and assets

**Website (`site/`)**

| Library                                                                                       | Used for                                                                                                                     | Licence                           |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| [Next.js](https://nextjs.org)                                                                 | Web framework                                                                                                                | MIT                               |
| [React](https://react.dev)                                                                    | User interface                                                                                                               | MIT                               |
| [three.js](https://threejs.org)                                                               | The draggable 3D map on desktop                                                                                              | MIT                               |
| [GSAP](https://gsap.com) and @gsap/react                                                      | Opening animation, letter-by-letter headline (SplitText), and the scroll story where the map becomes a quilt (ScrollTrigger) | GSAP Standard "No Charge" License |
| [Lenis](https://github.com/darkroomengineering/lenis)                                         | Smooth scrolling with the mouse wheel and on-page links                                                                      | MIT                               |
| [Tailwind CSS](https://tailwindcss.com)                                                       | CSS setup                                                                                                                    | MIT                               |
| [TypeScript](https://www.typescriptlang.org), [ESLint](https://eslint.org), React Compiler    | Code checking and builds                                                                                                     | Apache 2.0, MIT, MIT              |
| [sharp](https://sharp.pixelplumbing.com)                                                      | Image conversion (AVIF / WebP)                                                                                               | Apache 2.0                        |
| [Anek Latin and Anek Bangla](https://github.com/EkType/Anek) fonts by Ek Type, via Fontsource | Text in English and Bangla                                                                                                   | SIL Open Font License             |

**Design tools (repository root)**

| Library                                                                   | Used for                                   | Licence                            |
| ------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------- |
| three.js, [earcut](https://github.com/mapbox/earcut)                      | Building the 3D map scenes and buildings   | MIT, ISC                           |
| [esbuild](https://esbuild.github.io)                                      | Bundling the design pages                  | MIT                                |
| [Playwright](https://playwright.dev) (playwright-core) with Google Chrome | Rendering the map pictures and screenshots | Apache 2.0                         |
| [subset-font](https://github.com/papandreou/subset-font) (HarfBuzz)       | Trimming the fonts so pages load faster    | BSD-3-Clause, MIT                  |
| Fontsource packages (Anek Latin, Anek Bangla, Galada)                     | Font files for the design pages            | MIT packaging, fonts under SIL OFL |

**Pitch video** (made outside this repository)

| Tool                                                    | Used for                                        | Licence               |
| ------------------------------------------------------- | ----------------------------------------------- | --------------------- |
| Adobe After Effects                                     | Motion Graphics and Video Editing               | Paid                  |
| Lemo-Opuscar ink brush engine and sound tools (LemoLab) | Ink-wash scenes, plucked strings, sound effects | MIT                   |
| video-shotcraft (Wei Yihao)                             | Motion-graphics shots, adapted                  | Apache 2.0            |
| [Remotion](https://www.remotion.dev)                    | Rendering the video                             | Remotion License      |
| librosa, faster-whisper                                 | Matching the pictures to the voice              | ISC, MIT              |
| Space Grotesk, Cormorant Garamond                       | Fonts                                           | SIL Open Font License |

**Pitch deck:** laid out in Figma.

## What comes next

From **11 December 2026, 12:00 PM**, during the build window:

- A flood model trained on the Sen1Floods11 radar dataset, compared against a simple threshold baseline, with measured accuracy.
- Per-plot flood checks, the payout rules engine, claims, and a mock bKash payout with Bangla SMS.
- A bank and insurer dashboard with a flood-replay slider.

Every new AI tool, dataset, API and library will be added to this README as it is used.

## Team SilkSong

|                          |                                                            |
| ------------------------ | ---------------------------------------------------------- |
| **Wasef Rahman Swapnil** | Bangladesh University of Engineering and Technology (BUET) |
| **MD. Tahmid Hossain**   | University of Dhaka (DU)                                   |

## Links

- Live demo: https://floodshield-aethermind.vercel.app/
- Pitch video: https://youtu.be/FBsnlLQYRI0
- Pitch deck: https://drive.google.com/file/d/1Cx2sakkRWRb5ynT3lLJPof9S_-VpZ7mX/view?usp=sharing

## Licence

Code is released under the [MIT License](LICENSE). Map data © OpenStreetMap contributors. Contains modified Copernicus Sentinel data 2024.
