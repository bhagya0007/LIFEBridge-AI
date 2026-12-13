# LIFEBridge AI

**A bilingual website for turning scattered crisis messages into a report someone can read aloud.** Built for the [PromptWars × NEXORA challenge](https://hack2skill.com/event/promptwars-x-nexora/dashboard/challenges), in the Societal Impact category.

In the opening example, a person in **Ghaziabad** passes along a flood report from **Delhi**, while two messages disagree about whether children are stranded near **Gate 2** or **Gate 4** of a school. LIFEBridge separates the sender city from the incident city, attributes each claim to its source, surfaces the gate conflict without guessing, asks for missing details such as the school name, and lets the reviewer choose between a stripped shareable summary and an editable private call draft.

This is a developer prototype for adult reviewers using **fictional examples only** in India. It does **not** verify incidents, provide medical instructions, or dispatch responders. In an immediate emergency in India, [call 112](https://www.mha.gov.in/emergency-response-support-system-erss) directly. Never dial helplines during a demonstration.

## Quick local verification (~1 minute)

[`package.json`](package.json) targets Node.js `>=24.12.0 <25` (verified on Node.js `v24.24.0` and npm `11.21.3`). From the folder containing `package.json`, run:

~~~sh
npm ci
npm run check
npm run dev
~~~

Open the local URL printed by Vite (no sign-in required):

1. Keep the default **School flood** sample selected (**Remotely**): confirm **Sender** is `Ghaziabad`, **Incident site** is `Delhi`, **People** lists `Children`, and the conflict card flags `Gate 2 or Gate 4`.
2. Switch tabs to inspect per-message attributions under **Evidence** and context-aware **Next steps**.
3. Under **Summary**, type a fictional private landmark into the optional clarification field and click **Add**, then open **Review report** to confirm the **Shareable** draft omits raw messages, sender location, gates, attachment filenames, and the private note, while **Private call** preserves them only until the dialog closes or **New report** clears the workspace.
4. Click **हिन्दी** in the top bar to inspect the full Hindi interface, or use **Try a sample** to switch among the five fictional fixtures.

Other build and audit commands:

~~~sh
npm run portable         # Build standalone portable/index.html without Firebase/Gemini
npm audit --omit=dev     # Audit production runtime dependencies
~~~

## How the three modes differ

| Mode | Behaviour and boundaries |
|---|---|
| **Local rules** | Always runs in browser using deterministic English, Hindi, and Hinglish clause rules (`src/parser.ts` and `src/report.ts`). Attachments stay local preview-only (`Local draft`). Works offline and without any Firebase keys. |
| **Managed Gemini** | Optional client integration via Firebase AI Logic (`src/gemini.ts`) gated by a modal confirmation step (`Consent`), schema validation (`src/validation.ts`), and request race/abort isolation (`src/session.ts`). Never overwrites valid AI output with stale local guesses, and never labels a failed/fallback draft as Gemini. Requires configuration and App Check. |
| **Portable HTML** | Built via `npm run portable` (`portable/index.html`, exported locally as `LIFEBridge_Local_Demo.html`). Excludes Firebase, Gemini, debug App Check bootstrap, and dev QA tools (`src/quality.ts`), and embeds third-party notices inline. |

## Core design & safety boundaries

- **Source attribution & conflict handling:** Every text entry (up to 4) and image/audio attachment (up to 2, `<= 4 MB` each) keeps its source ID and reporter relation (`At the scene`, `Remotely`, `Unsure`). Pre-selection media checks (`inspectMedia`) reject mismatched container headers and over-limit files before any consent dialog or remote call. Explicit replacements (`X instead of Y` / `Y की जगह X`) preserve original vs. later alternatives without inventing timelines for unordered conflicts, duplicate reports never sum headcounts, and a failed mixed request falls back to text-only rules with an explicit warning rather than misattributing media.
- **Privacy & human review:** Shareable output is built exclusively from controlled labels (`title`, verified coarse city list, controlled summary flags) and omits raw messages, personal names, callbacks, addresses, sender cities, gate numbers, attachment names, clarification notes, and private call edits. Temporary private edits reset when closing **Review report**; **New report** clears on-page state and revokes blob object URLs.
- **Reviewed resource directory:** Help listings (`MHA ERSS 112`, `NDMA Sachet`, Delhi Flood Control, Ghaziabad District Helpline, `Goonj Rahat`) come strictly from static curated data; model-generated phone numbers, URLs, diagnoses, or dispatch claims are rejected by schema bounds.

## Measured local results & current verification status

Automated checks and isolated unconfigured builds measured on disk (`75` passed — `64` in `tests/report.test.mjs` and `11` in `tests/LIFEBridge_review.test.mjs`, `0` failed, `0` skipped; `0` vulnerabilities in `npm audit --omit=dev`; `102,184` bytes initial JS gzip within the `110,000`-byte entry budget):

- **Simulated vs. measured status:** An earlier text test exposed reversed gate chronology (`Gate 5` before `Gate 3`); the chronology fix passed simulated unit tests across EN/HI/Hinglish and mock Gemini variations (`tests/report.test.mjs`). An earlier image run (`LB-13`) showed `Local draft` where exact failure stage screenshots were unavailable; source-planned request/abort isolation (`src/session.ts`), mixed vs. media-only fallback notices, `FileReader` abort handling, predicate-scoped people/hazard separation (`R1`), location-scoped injury vs. no-injury association across separate gates without false gate conflict (`R2` / Phase 6.2), sentence-scoped historical/live attribution (`R3`/`R4`/`R9`), consistent water-update explanations in Summary, Assessment basis, and Next steps (`R5`/`R6` / Phase 6.2), cross-message flood+relief resources (`R7`), media order non-chronology (`R8`), and `LB-15` failure-matrix mocks passed automated tests. Accessibility checks (`Alt+Q` / `axe-core`) passed `19`–`21` rules with `0` automatic violations across EN & HI (`1280×800`, `640×400`, `390×844`, `320×568`), and audio/layout reflow verified cleanly across `320px` through `1440px`.
- **Unverified checks (not run in Phases 4–6.2):** Latest end-to-end live Gemini text and image/audio extractions, hosted App Check token verification, Lighthouse CLI run, physical OS Print/PDF rendering, and native screen-reader walkthroughs remain unverified.

### Isolated local screenshots (`Local draft`, AI disabled)

![School flood summary showing Ghaziabad sender, Delhi scene, Gate 2 vs Gate 4 conflict, and Local draft label](docs/images/school-flood-summary.png)

![Evidence tab attributing Gate 2 and sender Ghaziabad to Message 1 and Gate 4 and rising water to Message 2](docs/images/school-flood-evidence.png)

![Shareable preview inside Review report omitting raw messages, Ghaziabad sender city, gate numbers, and the added private landmark](docs/images/review-shareable-preview.png)

![Narrow 390px Hindi view showing स्कूल के पास बाढ़, स्थानीय ड्राफ्ट, sender/scene city separation, and gate conflict](docs/images/school-flood-hindi-mobile.png)

## Documentation & tests

- [Architecture, Firebase activation, and module map](docs/Architecture.md)
- [Measured vs. simulated evaluation evidence](docs/Evaluation.md)
- [16 fictional test scenarios (`LB-01`–`LB-16`)](tests/LIFEBridge_Test_Cases.json)
- [Automated regression & race-condition test suite](tests/report.test.mjs)
- [Third-party notices](public/THIRD-PARTY-NOTICES.txt)

## Background and directory sources

Young and colleagues described a sender-versus-scene coordinate problem in rescue reports during the [2018 Kerala floods, section 2.5](https://researchonline.ljmu.ac.uk/id/eprint/23709/1/Social%20sensing%20of%20flood%20impacts%20in%20India%20A%20case%20study%20of%20Kerala%202018.pdf#page=5). [NIDM’s Kerala floods report](https://www.nidm.mha.gov.in/PDF/pubs/KeralaFlood_18.pdf#page=73) describes people seeking assistance on behalf of others. All examples in this repository are fictional.

The help directory links to [MHA ERSS](https://www.mha.gov.in/emergency-response-support-system-erss), [NDMA Sachet](https://sachet.ndma.gov.in/), [Delhi flood control](https://ifc.delhi.gov.in/ifc/flood-control-rooms), [Ghaziabad district](https://ghaziabad.nic.in/en/helpline/), and [Goonj Rahat](https://goonj.org/rahat/). Listings record published public references only; recheck before real-world use.
