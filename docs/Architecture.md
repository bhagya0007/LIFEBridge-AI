# Website design and configuration

## Feature decisions

The primary user is an adult who received a crisis message or witnessed an incident. A report becomes useful when the next person can distinguish what is known, what is only reported and what is still missing. One screen provides an input area and an incident brief. On small screens the brief follows the inputs, and the top bar stays in normal document flow so scrolled or keyboard-focused controls are never obscured. There is no login and no multi-page onboarding.

| Moment       | Interaction                                                              | Acceptance condition                                                                                    |
| ------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Start        | Load a fictional school report or clear the page                         | The user can immediately see the Indian emergency number. No dispatch occurs.                           |
| Add evidence | Paste separate messages or preview images, screenshots and audio         | Editing sources invalidates the old result. Only the remote mode interprets media.                      |
| Analyse      | Run rules locally or confirm a Gemini request                            | User sees the correct mode, with malformed output rejected and no fabricated success.                   |
| Understand   | Review source labels, contradictory facts and one optional clarification | Missing city stays unknown. Two conflicting gates are shown together. Counts are never added.           |
| Act          | Read fixed action guidance and open original official sources            | Only reviewed links are available. Regional entries depend on the reported scene.                       |
| Share        | Compare editable private and restricted public versions                  | Public content excludes raw messages, files, precise landmarks and private edits. Nothing sends itself. |

## Code map

| Module                          | Responsibility                                                                                                                                                                                          |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| src/main.tsx                    | DOM root mount (`createRoot`) and dev-only App Check debug / QA hotkey (`Alt+Q`) bootstrap.                                                                                                             |
| src/App.tsx                     | Memoized top-level workspace container, stable `useCallback` handler wiring, language toggle, modal routing, toast state, and lazy AI bundle gate.                                                      |
| src/samples.ts                  | Five fictional bilingual (`EN`/`HI`/`Hinglish`) sample workspace fixtures (`School flood`, `Road accident`, etc.).                                                                                      |
| src/session.ts                  | Framework-free analysis controller (`createAnalysisController`), `AbortController` sequence-ID race cancellation across edits/resets, mixed fallback vs. media-only state resets, and `writeClipboard`. |
| src/config.ts                   | Pure Firebase Web environment readiness and localhost-only App Check debug host checks.                                                                                                                 |
| src/aiError.ts                  | Rule-driven bilingual error classifier masking SDK internals, tokens, and network/quota/timeout details.                                                                                                |
| src/Sources.tsx                 | Memoized inputs, stable `WeakMap` attachment keys, `decoding="async"` previews, pre-selection `inspectMedia` checks, attachment removal focus recovery, and object URL cleanup.                         |
| src/validation.ts               | Source identity/ID bounds (`buildSourcePlan`), schema validation (`validate`), media container header checks (`inspectMedia`), and non-overwriting model+local assembly (`assemble`).                   |
| src/patterns.ts                 | Precompiled module-scope EN/HI/Hinglish regex matchers, gate/location/count extractors, and claim types (`Fact`, `InjuryClaim`, `SourceMeta`).                                                          |
| src/parser.ts                   | Modular sentence/clause scanner for negation, replacements vs. conflicts, injury scoping, and temporal attribution (`analyzeMessage`).                                                                  |
| src/combine.ts                  | Multi-source aggregation, conflict/chronology resolution, and reviewed `resources` / `recommended` filter (`combine`, `localBrief`).                                                                    |
| src/narrative.ts                | Concise localized titles, summaries, warnings, assessment rationales, missing details, and prioritized follow-up questions.                                                                             |
| src/drafts.ts                   | Per-source evidence item builder (`evidenceItems`), context-aware Next steps planner (`actionPlan`), and privacy-filtered draft formatter (`draft`).                                                    |
| src/report.ts                   | Clean public reporting facade re-exporting core aggregation and narrative APIs with an acyclic module graph.                                                                                            |
| src/gemini.ts                   | Optional lazy-loaded AI gateway, safety instructions, response schema and per-source extraction.                                                                                                        |
| src/BriefCard.tsx               | Memoized incident brief tabs (Summary, Evidence, Next steps) and clarification input with shallow helpers.                                                                                              |
| src/Directory.tsx               | Memoized reviewed emergency helpline and official portal directory.                                                                                                                                     |
| src/Panels.tsx                  | Native dialogs, confirmation, lazy-memoized private editing, and shareable report exports.                                                                                                              |
| src/Scene.tsx and src/style.css | Memoized decorative SVG with hoisted static elements, `unicode-range`-scoped variable fonts, responsive and print layouts.                                                                              |
| src/quality.ts                  | Developer-only checks. This module stays out of production.                                                                                                                                             |

## Activate live Gemini

The standalone HTML is a local demo. To enable Gemini use the source project and an HTTPS deployment. No configuration values are included.

1. In the [Firebase console](https://console.firebase.google.com/), use a project you control and register a Web app. Open [Firebase AI Logic setup](https://firebase.google.com/docs/ai-logic/get-started?platform=web) and choose the Gemini Developer API. Keep billing unlinked when relying on eligible Spark free quota. Check current [pricing and limits](https://firebase.google.com/docs/ai-logic/pricing) first.
2. Configure [App Check for AI Logic](https://firebase.google.com/docs/ai-logic/app-check) with a reCAPTCHA Enterprise website key. Register the stable deployment hostname, check domain restrictions and verify enforcement. Use a separate registered test hostname for development. Never deploy debug credentials.
3. Copy the public Web app identifiers below into the Vercel environment for your project. Choose an available [Gemini model](https://firebase.google.com/docs/ai-logic/models) supporting image, audio and [structured JSON](https://firebase.google.com/docs/ai-logic/generate-structured-output). All five values must be present at build time.
4. Build the static Vite project using Node 24.x, **npm run check**, and output folder **dist**. The supplied vercel.json declares these build settings except the Node version, which is in package.json. Redeploy after configuration changes. Check that the public link opens signed out and that App Check accepts the exact domain.
5. Use **Analyse with Gemini** with fictional material after confirmation. Verify a successful response shows Gemini. Check source IDs, city separation and conflicting gates against the originals. Test media individually and together. A failed request or a locally generated sample does not establish a successful AI connection.

| Build variable           | Public value                                        |
| ------------------------ | --------------------------------------------------- |
| VITE_FIREBASE_API_KEY    | Web configuration apiKey for Firebase services only |
| VITE_FIREBASE_APP_ID     | Firebase Web appId                                  |
| VITE_FIREBASE_PROJECT_ID | Firebase projectId                                  |
| VITE_RECAPTCHA_SITE_KEY  | reCAPTCHA Enterprise public site key                |
| VITE_GEMINI_MODEL        | Model identifier available to this project          |

All VITE variables reach the browser. Never supply a Gemini Developer API secret, service-account JSON, private key, access token or reCAPTCHA secret. [Firebase key guidance](https://firebase.google.com/docs/ai-logic/faq-and-troubleshooting) distinguishes public app configuration from a Gemini API key. Apply appropriate API restrictions to public keys. Do not authorise the Gemini Developer API directly on the public Firebase key.

## Data handling and limits

Use synthetic inputs only. [Gemini API terms](https://ai.google.dev/gemini-api/terms) limit appropriate use of unpaid services and require care about age and region. This adult hackathon prototype is intended for fictional exercises in India. It is unsuitable for indiscriminate public collection of real emergency data.

The app keeps incident state in browser memory. After user confirmation the browser sends source text, selected role and attached files to Google's managed services. An SDK may store operational tokens. The app does not intentionally persist reports in browser storage. Clearing the local display cannot retract anything already sent. A file size or header check cannot certify that a file is safe. The remote model's results require human review. The structured facts are suggestions, not independent verification.

When Gemini is unavailable, enter text and use local analysis or edit the private draft. A loaded website can use the local logic without a new request. Opening a hosted page still needs connectivity. The standalone HTML contains local fonts and source rules. External directory links still require the internet.
