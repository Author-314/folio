# Folio token benchmark · selector

2026-12-30T13:11:03.482Z · gpt-6.3-astra · low effort · codex-cli 0.180.0-alpha.5.1 · Chromium 159.0.8154.113

Each result covers a fresh metered session plus automated browser checks. The local URL expired after verification. Deployment, hosting charges and monetary savings are unmeasured. [Machine-readable stages, attempts and payloads](usage.json) include the exact commit of each verified fixture.

## Matched results

Medians and ranges include retries in passing pairs with identical briefs, starting trees and checks. Completion uses all scheduled pairs, including blocked edits. Savings compare medians. Negative savings mean Folio used more tokens. The 25% target requires at least three comparable pairs with complete metering and equal completion rates.

| Brief | Pairs | Folio median [range] | Direct median [range] | Pass F / D | Savings | Target |
|---|---:|---:|---:|---:|---:|---|
| app build | 1 | 18649 [18649–18649] | 17482 [17482–17482] | 1/1 · 1/1 | -6.68% | Insufficient data |
| app edit | 1 | 16765 [16765–16765] | 17278 [17278–17278] | 1/1 · 1/1 | 2.97% | Insufficient data |
| site build | 1 | 18428 [18428–18428] | 17211 [17211–17211] | 1/1 · 1/1 | -7.07% | Insufficient data |
| site edit | 1 | 16780 [16780–16780] | 17049 [17049–17049] | 1/1 · 1/1 | 1.58% | Insufficient data |

## Metered work across all attempts

Input includes cached tokens. Output includes reasoning. A dash means unmeasured. Brief intake shares the generation or edit turn. Direct design and coding share the implementation turn. Deterministic approval, handoff, rendering and Playwright checks use zero model tokens. Time includes local orchestration and queueing.

| Route | Stage | Calls | Input | Cached | Output | Reasoning | Total |
|---|---|---:|---:|---:|---:|---:|---:|
| folio | brief intake | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | concept generation | 2 | 35234 | 14848 | 1843 | 0 | 37077 |
| folio | design editing | 2 | 33508 | 14848 | 37 | 0 | 33545 |
| folio | approval and handoff | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | implementation | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | browser verification | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | verification and fixes | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | deployment | 0 | — | — | — | — | — |
| direct | brief intake | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | concept generation | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | design editing | 2 | 34285 | 14848 | 42 | 0 | 34327 |
| direct | approval and handoff | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | implementation | 2 | 33686 | 14848 | 1007 | 0 | 34693 |
| direct | browser verification | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | verification and fixes | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | deployment | 0 | — | — | — | — | — |

## Run ledger

Order indicates which route ran first within each pair. Sources are isolated Git bundles. Use the commit in usage.json to inspect a particular revision. A blocked edit has no separate model session.

| Case | Order | Result | Tokens | Seconds | Calls | Receipt | Sources and browser evidence |
|---|---:|---|---:|---:|---:|---:|---|
| app-1-direct build | 2 | Pass | 17482 | 28.4 | 1 | — | [0a82d31a](app-1-direct/source.bundle) [1440](app-1-direct/build-1440.png) [1440-detail](app-1-direct/build-1440-detail.png) [390](app-1-direct/build-390.png) [390-detail](app-1-direct/build-390-detail.png) |
| app-1-direct edit | 2 | Pass | 17278 | 10.1 | 1 | — | [d808e9f2](app-1-direct/source.bundle) [1440](app-1-direct/edit-1440.png) [1440-detail](app-1-direct/edit-1440-detail.png) [390](app-1-direct/edit-390.png) [390-detail](app-1-direct/edit-390-detail.png) |
| app-1-folio build | 1 | Pass | 18649 | 37.7 | 1 | 1 | [5d724a8d](app-1-folio/source.bundle) [approval](app-1-folio/build-approval.png) [1440](app-1-folio/build-1440.png) [1440-detail](app-1-folio/build-1440-detail.png) [390](app-1-folio/build-390.png) [390-detail](app-1-folio/build-390-detail.png) |
| app-1-folio edit | 1 | Pass | 16765 | 11.8 | 1 | 2 | [6f4b544a](app-1-folio/source.bundle) [approval](app-1-folio/edit-approval.png) [1440](app-1-folio/edit-1440.png) [1440-detail](app-1-folio/edit-1440-detail.png) [390](app-1-folio/edit-390.png) [390-detail](app-1-folio/edit-390-detail.png) |
| site-1-direct build | 2 | Pass | 17211 | 17.4 | 1 | — | [fa2c3c4d](site-1-direct/source.bundle) [1440](site-1-direct/build-1440.png) [1440-detail](site-1-direct/build-1440-detail.png) [390](site-1-direct/build-390.png) [390-detail](site-1-direct/build-390-detail.png) |
| site-1-direct edit | 2 | Pass | 17049 | 11.0 | 1 | — | [ea43050a](site-1-direct/source.bundle) [1440](site-1-direct/edit-1440.png) [1440-detail](site-1-direct/edit-1440-detail.png) [390](site-1-direct/edit-390.png) [390-detail](site-1-direct/edit-390-detail.png) |
| site-1-folio build | 1 | Pass | 18428 | 30.0 | 1 | 1 | [31b592ef](site-1-folio/source.bundle) [approval](site-1-folio/build-approval.png) [1440](site-1-folio/build-1440.png) [1440-detail](site-1-folio/build-1440-detail.png) [390](site-1-folio/build-390.png) [390-detail](site-1-folio/build-390-detail.png) |
| site-1-folio edit | 1 | Pass | 16780 | 18.0 | 1 | 2 | [c62f352a](site-1-folio/source.bundle) [approval](site-1-folio/edit-approval.png) [1440](site-1-folio/edit-1440.png) [1440-detail](site-1-folio/edit-1440-detail.png) [390](site-1-folio/edit-390.png) [390-detail](site-1-folio/edit-390-detail.png) |
