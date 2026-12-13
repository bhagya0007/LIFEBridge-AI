# LIFEBridge AI

**A bilingual website for turning scattered crisis messages into a report someone can read aloud.** Built for the [PromptWars × NEXORA challenge](https://hack2skill.com/event/promptwars-x-nexora/dashboard/challenges), in the Societal Impact category.

A person in **Ghaziabad** forwards a flood report from **Delhi**. One message says **Gate 2**, another says **Gate 4**. LIFEBridge keeps the sender and the incident separate, shows where each gate was mentioned and asks for confirmation. The reviewer chooses what belongs in a private call brief and what can appear in a shareable draft.

This is a developer prototype for adult reviewers using **fictional examples only** in India. It does **not** verify incidents, provide medical instructions, or dispatch responders. In an immediate emergency in India, [call 112](https://www.mha.gov.in/emergency-response-support-system-erss) directly. Never dial helplines during a demonstration.

## Try the school flood scenario

Start a **New report** and paste this fictional message into one text field.

> Children are stuck near the school, roads are blocked and water levels are rising.

Run the local text analysis. Check **Evidence** for stranded children, blocked access and rising water. The incident city and headcount should stay unknown. Add a separate message saying “A contact says the school is in Delhi.” Run the analysis again and check how the location question and resource list change. Switch to Hindi to review the same facts.

For a configured Gemini demo, repeat with a staged image of an empty flooded street after reviewing the consent notice. Check each source in **Evidence**. The text reports the children and the change in water level. A still image alone cannot verify either claim.

### Assumptions and limits

- One workspace covers one possible incident. If messages describe separate events, review them separately.
- A forwarded message can describe a place far from the sender. Neither the sender’s location nor a missing count determines where the incident occurred or how many people are affected.
- English, Hindi and Hinglish text rules cover a limited set of phrases and Indian place names. The reviewer checks every result. No contact is made automatically.

## Quick local verification (~1 minute)

[`package.json`](package.json) targets Node.js `>=24.12.0 <25` (verified on Node.js `v24.24.0` and npm `11.21.3`). From the folder containing `package.json`, run:

```sh
npm ci
npm run check
npm run dev
```

Open the local URL printed by Vite (no sign-in required):

1. Keep the default **School flood** sample selected (**Remotely**): confirm **Sender** is `Ghaziabad`, **Incident site** is `Delhi`, **People** lists `Children`, and the conflict card flags `Gate 2 or Gate 4`.
2. Switch tabs to inspect per-message attributions under **Evidence** and context-aware **Next steps**.
3. Under **Summary**, type a fictional private landmark into the optional clarification field and click **Add**, then open **Review report** to confirm the **Shareable** draft omits raw messages, sender location, gates, attachment filenames, and the private note, while **Private call** preserves them only until the dialog closes or **New report** clears the workspace.
4. Click **हिन्दी** in the top bar to inspect the full Hindi interface, or use **Try a sample** to switch among the five fictional fixtures.

Other build and audit commands:

```sh
npm run portable         # Build standalone portable/index.html without Firebase/Gemini
npm audit --omit=dev     # Audit production runtime dependencies
```

## How the three modes differ

| Mode               | Behaviour and boundaries                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Local rules**    | Always runs in browser using deterministic English, Hindi, and Hinglish clause rules (`src/parser.ts` and `src/report.ts`). Attachments stay local preview-only (`Local draft`). Works offline and without any Firebase keys.                                                                                                                                          |
| **Managed Gemini** | Optional client integration via Firebase AI Logic (`src/gemini.ts`) gated by a modal confirmation step (`Consent`), schema validation (`src/validation.ts`), and request race/abort isolation (`src/session.ts`). Never overwrites valid AI output with stale local guesses, and never labels a failed/fallback draft as Gemini. Requires configuration and App Check. |
| **Portable HTML**  | Built via `npm run portable` (`portable/index.html`, exported locally as `LIFEBridge_Local_Demo.html`). Excludes Firebase, Gemini, debug App Check bootstrap, and dev QA tools (`src/quality.ts`), and embeds third-party notices inline.                                                                                                                              |

## Core design & safety boundaries

- **Source attribution & conflict handling:** Every text entry (up to 4) and image/audio attachment (up to 2, `<= 4 MB` each) keeps its source ID and reporter relation (`At the scene`, `Remotely`, `Unsure`). Pre-selection media checks (`inspectMedia`) reject mismatched container headers and over-limit files before any consent dialog or remote call. Explicit replacements (`X instead of Y` / `Y की जगह X`) preserve original vs. later alternatives without inventing timelines for unordered conflicts, duplicate reports never sum headcounts, and a failed mixed request falls back to text-only rules with an explicit warning rather than misattributing media.
- **Privacy & human review:** Shareable output is built exclusively from controlled labels (`title`, verified coarse city list, controlled summary flags) and omits raw messages, personal names, callbacks, addresses, sender cities, gate numbers, attachment names, clarification notes, and private call edits. Temporary private edits reset when closing **Review report**; **New report** clears on-page state and revokes blob object URLs.
- **Reviewed resource directory:** Help listings (`MHA ERSS 112`, `NDMA Sachet`, Delhi Flood Control, Ghaziabad District Helpline, `Goonj Rahat`) come strictly from static curated data; the app never uses model output to create a contact button or a resource URL.

## What we checked

All **79 tests** pass (`0` failed, `0` skipped, including 11 independent review cases in [`tests/LIFEBridge_review.test.mjs`](tests/LIFEBridge_review.test.mjs)). The default entry bundle measured **104,262 bytes** gzipped (within the 110,000-byte entry budget). The production dependency audit reported zero known vulnerabilities. [Evaluation and reproduction notes](docs/Evaluation.md) include setup details, runtime checks, and test limits.

| Scenario                                                           | Behaviour checked                                                                              |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Two sources disagree about a gate                                  | Keep both candidates visible without treating upload order as evidence of chronology.          |
| One gate has an injury report and another has no reported injuries | Preserve the association in the private brief and omit precise gates from the shareable draft. |
| A road is cut off                                                  | Report blocked access without inferring that people are stranded.                              |
| The reviewer edits a report while an analysis is pending           | Ignore the superseded result.                                                                  |
| A simulated remote request fails                                   | Identify the text-only fallback and omit unprocessed media.                                    |

The final hosted Gemini text and media flows, production App Check, native screen readers and physical print output still need verification. The screenshots below show local text mode.

### Isolated local screenshots (`Local draft`, AI disabled)

![School flood summary showing Ghaziabad sender, Delhi scene, Gate 2 vs Gate 4 conflict, and Local draft label](docs/images/school-flood-summary.png)

![Evidence tab attributing Gate 2 and sender Ghaziabad to Message 1 and Gate 4 and rising water to Message 2](docs/images/school-flood-evidence.png)

![Shareable preview inside Review report omitting raw messages, Ghaziabad sender city, gate numbers, and the added private landmark](docs/images/review-shareable-preview.png)

![Narrow 390px Hindi view showing स्कूल के पास बाढ़, स्थानीय ड्राफ्ट, sender/scene city separation, and gate conflict](docs/images/school-flood-hindi-mobile.png)

## Documentation & tests

- [Architecture, Firebase activation, and module map](docs/Architecture.md)
- [Measured vs. simulated evaluation evidence](docs/Evaluation.md)
- [16 fictional test scenarios (`LB-01`–`LB-16`)](tests/LIFEBridge_Test_Cases.json)
- [Automated regression and request handling tests](tests/report.test.mjs)
- [Independent review cases](tests/LIFEBridge_review.test.mjs)
- [Third-party notices](public/THIRD-PARTY-NOTICES.txt)

## Background and directory sources

Young and colleagues described a sender-versus-scene coordinate problem in rescue reports during the [2018 Kerala floods, section 2.5](https://researchonline.ljmu.ac.uk/id/eprint/23709/1/Social%20sensing%20of%20flood%20impacts%20in%20India%20A%20case%20study%20of%20Kerala%202018.pdf#page=5). [NIDM’s Kerala floods report](https://www.nidm.mha.gov.in/PDF/pubs/KeralaFlood_18.pdf#page=73) describes people seeking assistance on behalf of others. All examples in this repository are fictional.

The help directory links to [MHA ERSS](https://www.mha.gov.in/emergency-response-support-system-erss), [NDMA Sachet](https://sachet.ndma.gov.in/), [Delhi flood control](https://ifc.delhi.gov.in/ifc/flood-control-rooms), [Ghaziabad district](https://ghaziabad.nic.in/en/helpline/), and [Goonj Rahat](https://goonj.org/rahat/). Listings record published public references only; recheck before real-world use.
