# FloodShield lab: the guide for moving work into the real website

This folder is the workshop. Everything is built and tested here first. **Nothing here is committed to the
website repository.** From the start of the build window (now 10 December, 12:00 PM) one finished piece a day is
moved into the website repo, checked again there (and improved where we see a better way), and committed.

The organisers allowed building in a separate folder before the window opens (Discord announcement).
**Keep a screenshot of that announcement**, in case anyone questions the commit history.

## Dates

- Build window: **moved to 10 December 12:00 PM** (organisers' update, 8 December; it was 8 December). End date
  and Demo Day as last known: until 20 December, Demo Day 21 December (code freeze). **To confirm** whether the end
  moved too; the day-by-day table below still shows the old dates and shifts once that is known.
- Check that the rulebook's "commits on at least 8 days, from your own GitHub account" still applies with the new dates.

---

## The Demo Day story (about 5 minutes)

One path, live, on a place the judge watches you choose.

1. **Mark a plot, see its flood history.** Draw an area on the map (any flood-prone place in Bangladesh).
   A risk card appears: how many of the last monsoons it flooded (from our model run over Sentinel-1 since 2017),
   how long the water usually stayed, when it last flooded, plus permanent and seasonal water from JRC
   (1984 onward). From those counts: a risk level and a suggested premium, with the formula shown.
2. **Enrol it.** A farm loan with flood cover added inside it. Try a plot on a river: it is refused.
   The cover shows "Waiting for crop": it becomes **active only when radar sees rice growing on the plot**
   (the plot's crop curve is shown). An empty plot never gets active cover.
3. **Run demo.** The app finds a real past flood that covered this place, fetches the real radar passes
   before and during it, and **the flood model (IBM-ESA TerraMind-base-Flood + GFM normal water + our episode
   rule, see `pipeline/external/README.md`) detects the flood live, pass by pass**. The map turns blue step by
   step, the plot's new-water share climbs, and when the payout rule is met a notification fires.
   It is always labelled as a replay, e.g. "Replaying the real August 2024 flood as if it were happening today".
4. **The money, in two stages.** Stage 1 opens by itself the moment the flood rule is met: fast relief, the next
   installments to the bank first, the rest to bKash, and the Bangla SMS arrives on a phone. The replay carries on
   after the water goes down: if the crop curve does not recover, **stage 2 pays the rest of the cover**; if it
   recovers, nothing more is paid.
5. **The proof.** The Feni 2024 table (agreement with UNOSAT on the same pixels): our main map vs. our own U-Net vs.
   Copernicus GFM, with settings chosen on a different flood (Sylhet 2024) first (measured numbers only), our Feni
   map next to UNOSAT's official map, and how well the crop check works.
6. **The business.** "If 2024 repeats": how many insured plots would be paid, the total payout, and how many loans
   stay in good standing.

Not in the demo: live training, half-finished extras, anything that only works with good internet.

## How the system fits together

```
 Website (Next.js, Vercel)  ──calls──►  Flood service (Python, local GPU)  ──reads──►  Microsoft Planetary Computer
   map, plots, claims,                   fetch radar, optical, DEM for an area + dates (Sentinel-1, Sentinel-2, DEM)
   dashboards, SMS                       detect flood (IBM model + GFM normal water)    ──reads──►  Copernicus GFM (EODC)
        │                                per-plot numbers, flood history
        ▼                                cached results for offline use
   Firebase (database, sign-in, photo storage)
```

- **The flood service runs on the laptop**, because Vercel cannot run PyTorch. On Demo Day both the website and
  the service run on the laptop. The honest answer to "where does this run?": in production, a GPU server
  processes every new satellite pass; for the demo, the laptop is that server.
- **Everything the demo needs is cached.** If fetching is slow or the internet drops, the service quietly uses
  pre-downloaded data for the rehearsed places.
- **Plot size is limited** (a field up to about a village), so fetching stays fast.
- **"Any place" means Bangladesh**, through a list of known flood events whose dates are checked against the
  Copernicus flood maps (e.g. Feni Aug 2024, Sylhet/Sunamganj Jun 2022, northern districts 2019 and 2020).
- **History is shown as counts, never as a "chance of flooding"**: "flooded in 5 of the last 8 monsoons" is a
  fact from data; a percentage chance would be a prediction we cannot back up.

## Folders

| Lab folder | What it is | Goes to |
|---|---|---|
| `app/` | A copy of the website with the new features added | `Website/site/` (only the files listed for that day) |
| `app/src/lib/floodshield/` | Core logic: types, rules engine, data contract, tests | `Website/site/src/lib/floodshield/` |
| `pipeline/` | Python: training, the flood service, history precomputation | `Website/pipeline/` (code only, never data or model files) |
| `contract/` | The file format between the Python side and the website | `Website/docs/contract.md` |
| `data/` | Datasets, cached radar, model files (large) | **Never committed.** Sources listed in the README |
| `tools/` | uv and Python 3.12 | Not committed |

Drive C is almost full, so every cache and environment lives on drive D (`D:\tmp\...`, `lab\tools\`).

## Transfer plan, one piece a day

Each day: copy the listed files, run `npm test` and `npm run build` in `Website/site`, add anything new to the
README (rule 7.2: every library, outside API, dataset and AI tool), then commit with a plain message.

| Day | Date | Piece | Status |
|---|---|---|---|
| 1 | Dec 8 | Core types, payout rules engine **with policy status (waiting for crop / active) and the two-stage payout**, data contract, tests (Vitest): `src/lib/floodshield/*`, `package.json` (vitest, @types/node 24, `test` script) | Built and tested (28 tests) |
| 2 | Dec 9 | Firebase: database, sign-in with roles (field officer, bank, insurer), demo data | |
| 3 | Dec 10 | Flood model: threshold baseline, U-Net training, measured accuracy table (`pipeline/floodmodel/`, `setup.ps1`, `requirements.txt`, `download_sen1floods11.py`) | Built and measured |
| 4 | Dec 11 | Flood service: fetch radar for an area and dates, detect water, per-plot numbers, cache | Core built (`scenes.py`, `infer.py`, `event.py`) |
| 5 | Dec 12 | Flood-event list for Bangladesh, and the "Run demo" replay with the notification | |
| 6 | Dec 13 | Automatic claims from the replay: stage 1 payout and split, audit log | |
| 7 | Dec 14 | Marking a plot on the map, enrolment with loan and cover, refusing rivers and overlaps | |
| 8 | Dec 15 | Flood history and seasonal "normal water": precomputed for demo districts, plus JRC; risk card and premium | |
| 9 | Dec 16 | **Crop check**: rice growth curve from radar; cover becomes active when a crop is seen; stage 2 recovery check | |
| 10 | Dec 17 | Bangla SMS (Gemini helper, templates as fallback), mock bKash, notifications | |
| 11 | Dec 18 | Model page (accuracy, UNOSAT comparison, crop check results); bank and insurer dashboard; "if 2024 repeats" | |
| 12 | Dec 19 | Polish, offline check (internet off, demo still works), README | |
| 13 | Dec 20 | Demo rehearsal, fixes only | |

### The crop check and the two-stage payout

**Why:** a payout based only on water would pay a farmer who never planted (moral hazard), and would pay in full
even when the crop survived (basis risk, which every index insurance has).

**Crop check (no crop, no cover).**
- At enrolment the field officer records crop, variety, planting date, with a geotagged photo.
- From radar: a newly planted paddy is flooded and dark; as rice grows, the VH signal rises week by week. The plot's
  pass-by-pass curve is compared with that pattern. Bare or fallow fields do not follow it.
- Policy status: `waiting_for_crop` → `active` when the pattern is seen (or a field officer confirms with a photo).
  A flood on a plot that never became active does **not** pay automatically: it goes to review with the reason.

**Two-stage payout.**
- **Stage 1 (fast relief):** when the flood rule is met, a part of the tier's payout is paid at once, bank first.
- **Stage 2 (after the water goes down):** over the next passes, the crop curve is checked. If it does not recover
  (stays bare, or is replanted), the rest of the tier's payout is paid. If it recovers, nothing more is paid.
- The farmer can still appeal with a photo within 7 days, in either direction.
- How much is stage 1 vs. stage 2, how many passes the recovery check waits, and how long each crop stage and
  variety survives under water are **decisions to back with sources** (BRRI / IRRI submergence research), not guesses.
- The crop check's accuracy is measured and shown, like the flood model's.

Extras only if time is left: **photo/video evidence (below)**, flood warnings, flood-tolerant seed advice.

### Photo and video evidence (extra, after the core days)

A second layer next to the satellite, never the trigger: **stage 1 stays satellite-only** (no one has to film during
a flood). Photos are used at **enrolment** (baseline), **stage 2** (next to the radar crop curve) and **appeals**
(e.g. flood under trees that radar missed, or where GFM cannot see).
- **Same land:** at enrolment the field officer films the plot from 2-3 fixed photo points with landmarks (tree,
  house, pole, raised path); the app stores GPS, compass direction and tilt. Later the app guides the farmer to the
  same point and shows the old photo faintly over the camera. GPS must be inside or next to the plot polygon.
- **Not faked or edited:** prevention, not detection. Capture inside our app only (no gallery uploads); a short live
  video with a random instruction ("pan from the tree to the house"); server time and a hash taken at capture;
  the phone's integrity check (Android Play Integrity).
- **Gemini** compares the baseline and new photos (same landmarks? flood or crop damage visible? anything odd?) and
  writes a score with reasons **for a human reviewer**. It never rejects a claim on its own, and it does not decide
  whether the crop is destroyed: the radar crop curve and the reviewer do.
- Many farmers have basic phones: the field officer or a village agent often films.
- Demo version: enrolment photos with GPS and direction; an appeal photo taken in the app; Gemini's comparison and
  the location check shown to the reviewer ("same place: likely; flood damage: visible; location: inside plot").
  Needs the Gemini API key from your own account.

**Build plan (about 3 days, after the core days; needs the Firebase project and the Gemini key).**

| Part | Tool |
|---|---|
| Capture on the phone | Our Next.js site in the phone browser: `getUserMedia` / `MediaRecorder` (camera only, no file picker), Geolocation, DeviceOrientation (compass, tilt), DeviceMotion during video |
| Fingerprint | Web Crypto SHA-256 on the phone, checked again on the server |
| Storage | Firebase Storage (files) + Firestore (details), write-once security rules |
| Location | Turf.js: GPS point inside the plot polygon (+ GPS accuracy, at most 30 m) |
| Same place, classic | OpenCV ORB + RANSAC in the Python service: landmark points matching the baseline photo |
| Same place / damage, AI | Gemini API (`@google/genai`, a current Flash model), server only, fixed JSON answer format |
| Decision logic | `src/lib/floodshield/evidence.ts`, plain functions with Vitest tests |
| Reviewer view | Dashboard page: photos side by side, map with plot and GPS point, list of checks |

A website cannot use Android Play Integrity; production would be a native Android app (Play Integrity, C2PA content
credentials where the phone supports them). Say so in the pitch.

How it works:
1. **Enrolment:** the field officer draws the plot and photographs it from 2-3 fixed photo points (GPS + accuracy,
   compass, tilt, time, fingerprint; the server adds its own time). These photos can also confirm the crop.
2. **Stage 2 or appeal:** the app leads the farmer / agent to the nearest photo point, shows the baseline photo faintly
   over the camera and an arrow for the direction; for video, a random instruction ("pan from the tree to the
   house") and a 10 s clip with motion data; a few frames are taken from the clip.
3. **Checks**, each pass / warning / fail / unclear with a reason: inside the plot; same viewpoint (compass within
   ±30°); fresh (server and phone time within 10 min, after the flood began); untouched (fingerprint); live (motion
   matches the instructed pan, frames show it); same place, classic (OpenCV) and AI (Gemini names the landmarks);
   damage visible (Gemini describes it, never "destroyed: yes"); satellite agrees (radar saw new water on the plot
   around that date; if not, it is the "radar missed it" appeal case).
4. **Combined:** any fail → "inconsistent: check carefully"; any warning or unclear → "needs a look"; all pass →
   "consistent". **Never pays or rejects by itself**: the reviewer decides; every check goes to the audit log.
5. **Fallbacks:** without internet or Gemini, the AI checks show "unavailable" and the rest still run; Gemini answers
   for the rehearsed demo plots are cached. Gemini receives only images and the question, never names, phone numbers
   or loan details.

Build order: (1) `evidence.ts` + tests, ½ day; (2) capture page + upload, 1 day; (3) server checks (Turf, OpenCV,
Gemini), 1 day; (4) reviewer page, ½ day; (5) measuring, ½ day: a small set of photo pairs (same place on different
days, look-alike places, edited and AI-made fakes), taken with your help, and how often each check is right, reported
even if modest. If time runs short, cut the video/liveness check first, then OpenCV; the minimum is photos + GPS +
compass + Gemini + reviewer page.

## Done in the lab so far

- **Core logic** (`app/src/lib/floodshield/`), 20 tests passing:
  - `types.ts`: farmers, plots, loans, policies, versioned payout rules, observations, claims, audit log.
  - `rules.ts`: flood days counted only between two radar passes in a row that both see the water; the
    highest tier met wins; never above the cover; one claim per flood (a higher tier upgrades it); bank paid
    first, up to 2 installments, at most 80% of the payout and never more than is owed; large claims go to review;
    every decision comes with plain reasons for the audit log.
  - **No crop, no cover**: a policy is `waiting_for_crop` until a crop is confirmed; a flood on a plot that never
    became active pays nothing automatically and goes to review, with the reason.
  - **Two stages**: `decide` is stage 1 (50% of the tier's payout at once, a placeholder share); `decideStage2` waits
    for 2 clear crop checks after the water has gone: all growing → crop recovered, nothing more; any not growing →
    the rest is paid; not enough checks within 30 days → review. The bank's limits hold across both stages, and its
    80% cap applies to each payment too, so the farmer receives part of every payment, stage 1 included.
  - `contract.ts`: checks a pipeline run and lists every problem; accepts an optional `cropStatus` per observation.
  - `demo-data.ts`: the website's demo plots. Totals over both stages match the site when the crop does not recover
    (Rahima ৳20,000 with ৳8,000 to the bank; Karim ৳7,500 with ৳6,000). In the demo data Karim's crop recovers, so
    he gets stage 1 only (৳3,750: ৳3,000 to the bank, ৳750 to him), and a new plot that was never planted gets
    nothing automatically. **The website's demo section must be updated to show the two stages** (Day 6).
- **Training data**: Sen1Floods11 hand-labelled set in `data/sen1floods11/` (446 radar chips with labels,
  permanent-water masks and the official splits, about 700 MB).
- **Pipeline environment**: `pipeline/setup.ps1`, Python 3.12 and PyTorch 2.11 for CUDA 12.8. Checked: it runs on the RTX 5070.
- **Flood model, first version** (`pipeline/floodmodel/`). Run from `lab/pipeline` with `.venv\Scripts\python.exe -m floodmodel.<step>`:
  `baseline` (classic methods), `train` (U-Net, about 5 minutes on the RTX 5070), `compare` (writes `results/metrics.json`
  in the contract format and `results/comparison.md`). Model file: `data/models/unet-resnet34.pt` (93 MB, not committed).
  Measured on Sen1Floods11 chips the model never trained on (IoU: overlap between found water and real water):

  | Model | Test chips, 11 countries | Bolivia, a country never seen in training |
  |---|---|---|
  | Otsu threshold | 0.211 | 0.350 |
  | Fixed threshold (VV < −16.75 dB, chosen on training chips) | 0.464 | 0.441 |
  | **U-Net, ResNet34 (ours)** | **0.679** (F1 0.809) | **0.658** (F1 0.794) |

  The best epoch (62 of 80) was chosen on the validation chips only. Bolivia has just 15 chips, so its number moves
  more between runs; a 2-epoch smoke test happened to score higher there, but the fair number is the one above.
  Still to do: try fine-tuning a foundation model (Prithvi-EO-2 / TerraMind) against this.
- **Real Feni flood, August 2024** (`floodmodel/scenes.py`, `infer.py`, `event.py`, `dryseason.py`, `reference.py`).
  12 real Sentinel-1 passes (1 Aug–15 Sep 2024) over a 25 × 39 km area of Feni, read from Microsoft Planetary Computer,
  run through our model in overlapping tiles. Outputs: `pipeline/runs/feni-2024-08/` (`passes.json`, one flood
  picture per date in `overlays/`, agreement files). Radar cached in `data/cache/` (not committed).
  - **Passes come from three orbit tracks** (41 and 114 ascending, 77 descending): 4, 6, 9, 16, 18, 21, 28, 30 August,
    2 to 7 days apart. Each track sees wet land differently, so **new water is always measured against the same track**.
  - **Agreement with UNOSAT's official map** (FL20240825BGD, CC BY-SA; another organisation's satellite analysis,
    not ground truth), inside the area UNOSAT analysed:

    | UNOSAT window | Normal water taken from | Flooded share, ours / UNOSAT | IoU | F1 | Precision | Recall |
    |---|---|---|---|---|---|---|
    | 18–26 Aug | early August (pre-flood) | 14.3% / 27.9% | 0.329 | 0.496 | 0.731 | 0.375 |
    | 18–26 Aug | dry season (Feb–Mar) | 27.3% / 28.3% | **0.566** | **0.723** | 0.736 | 0.710 |
    | 28 Aug–4 Sep | early August (pre-flood) | 15.6% / 23.5% | 0.411 | 0.583 | 0.731 | 0.484 |
    | 28 Aug–4 Sep | dry season (Feb–Mar) | 23.0% / 23.8% | **0.552** | **0.711** | 0.724 | 0.698 |

  - Speed: about 2.5 minutes per pass for the whole 25 × 39 km area on this connection, **about 11 seconds per pass
    for a village-sized plot** (3 × 3 km), which is what the live demo needs.
- **Flood model, main version (decided 9 Dec)** (`pipeline/external/`, runs in `.venv-tt`; full write-up in
  `pipeline/external/README.md`). **IBM-ESA TerraMind-base-Flood, as published** (Apache 2.0; radar + Sentinel-2 +
  DEM at 4 dates), flood probability > 0.95, minus **Copernicus GFM's monthly normal water**, with our **episode
  rule** (the "before" image stays on the last pass before the flood while the flood lasts). Settings chosen on
  Sylhet June 2024 only; Feni is the final test. Our U-Net stays as the radar-only backup / second opinion.

  | Feni 2024, agreement with UNOSAT (IoU) | 18–26 Aug | 28 Aug–4 Sep |
  |---|---|---|
  | **Main: IBM + GFM normal water + episode rule** | **0.620** (P 0.756, R 0.775) | **0.655** (P 0.664, R 0.979) |
  | Our U-Net, dry-season normal water | 0.566 (P 0.736, R 0.710) | 0.552 (P 0.724, R 0.698) |
  | Copernicus GFM, published map | 0.296 (P 0.994) | 0.625 (P 0.973) |

  Weak spot: precision in the second window (it flags 35% of the area, UNOSAT 24%), likely Aman paddy planted after
  the "before" image. Tested and rejected: fine-tuning IBM's model on Bangladesh, a U-Net brightness correction, a
  radar-history check and a "low land + connected" check (numbers in the external README).
  Cost: 168 M parameters, needs the GPU; 13–24 s per pass for the whole Feni area (not yet timed for a village plot).
- The lab copy moves the site's Node type definitions from v20 to v24 (needed by Vitest). This goes in with Day 1.

## Open questions and things to upgrade

1. **Radar passes vs. day thresholds: mostly solved.** Counting all three orbit tracks, passes over Feni come
   2 to 7 days apart, so "3 days" and "5 days" can be told apart. The rules engine already counts any track.
   The website's demo numbers (e.g. Karim "4 days") should be re-made from the real pass dates when the demo data is redone.
2. **Which "normal water" decides payouts? Mostly settled (9 Dec).** The main map removes Copernicus GFM's monthly
   normal water (permanent + water normally present that calendar month, 2017-2021), and the episode rule keeps the
   "before" image from before the flood. Still open: paddy planted between the "before" image and the flood can be
   flagged (Feni second window). "The same weeks in earlier years, same orbit track" remains a possible upgrade,
   reusing the flood history work.
3. **Risk level and premium formula**: built only from the counted history, and shown in full on the card.
   No made-up probabilities.
4. **Damage estimate** (duration × extent × crop stage): its numbers must come from a source
   (DAE damage reports or published rice submergence studies). Not built yet; optional.
5. **Firebase emulator** needs Java 11 or newer, which is not installed. Needed to test the database and sign-in locally.
6. **You create these in your own accounts**: the Firebase project, and a Gemini API key.
7. **SMS on a real phone** needs an SMS provider account; otherwise show the message on a phone mock-up.
8. **Two-stage payout numbers**: the stage 1 / stage 2 split, how many passes the recovery check waits, and how
   long rice survives under water by stage and variety. Back each with a source (BRRI / IRRI) before they go on the site.
9. **Crop check accuracy**: test it on real plots (fields seen with and without rice) and report the result, even if
   it is modest; if radar alone is not reliable enough, the field officer's photo confirms the crop instead.
10. **Flood model next steps** (all chosen on validation, never on Feni):
    - Add **Chattogram 2021** (Aman season) as a second validation event; one event (Sylhet) proved a weak basis.
    - Payout cross-check: pay automatically only where IBM and the U-Net (and GFM where it can see) agree; send the
      rest to review. Needs U-Net maps on the validation blocks (Sylhet done, Chattogram not yet).
    - Time IBM's model on a village-sized plot; the live demo needs it fast, and its Sentinel-2, DEM and GFM inputs
      must be in the offline cache too.
    - Future work for the pitch: NISAR L-band (free since 2026, sees water under crops; validated data only from
      Oct 2026), and Sentinel-1C/1D (more passes than during the 2021-2024 floods we tested on).
