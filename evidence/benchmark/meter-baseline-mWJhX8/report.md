# Folio token benchmark · baseline

2026-12-30T13:05:03.977Z · gpt-6.3-astra · low effort · codex-cli 0.180.0-alpha.5.1 · Chromium 159.0.8154.113

Each result covers a fresh metered session plus automated browser checks. The local URL expired after verification. Deployment, hosting charges and monetary savings are unmeasured. [Machine-readable stages, attempts and payloads](usage.json) include the exact commit of each verified fixture.

## Matched results

Medians and ranges include retries in passing pairs with identical briefs, starting trees and checks. Completion uses all scheduled pairs, including blocked edits. Savings compare medians. Negative savings mean Folio used more tokens. The 25% target requires at least three comparable pairs with complete metering and equal completion rates.

| Brief | Pairs | Folio median [range] | Direct median [range] | Pass F / D | Savings | Target |
|---|---:|---:|---:|---:|---:|---|
| app build | 3 | 22388 [22310–22477] | 17478 [17469–17480] | 3/3 · 3/3 | -28.09% | Missed |
| app edit | 3 | 18112 [17949–18280] | 17274 [17263–17280] | 3/3 · 3/3 | -4.85% | Missed |
| site build | 3 | 22079 [22061–22197] | 17219 [17218–17263] | 3/3 · 3/3 | -28.22% | Missed |
| site edit | 3 | 17757 [17724–17894] | 17096 [17094–17108] | 3/3 · 3/3 | -3.87% | Missed |

## Metered work across all attempts

Input includes cached tokens. Output includes reasoning. A dash means unmeasured. Brief intake shares the generation or edit turn. Direct design and coding share the implementation turn. Deterministic approval, handoff, rendering and Playwright checks use zero model tokens. Time includes local orchestration and queueing.

| Route | Stage | Calls | Input | Cached | Output | Reasoning | Total |
|---|---|---:|---:|---:|---:|---:|---:|
| folio | brief intake | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | concept generation | 6 | 128659 | 53248 | 4853 | 0 | 133512 |
| folio | design editing | 6 | 107605 | 44544 | 111 | 0 | 107716 |
| folio | approval and handoff | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | implementation | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | browser verification | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | verification and fixes | 0 | 0 | 0 | 0 | 0 | 0 |
| folio | deployment | 0 | — | — | — | — | — |
| direct | brief intake | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | concept generation | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | design editing | 6 | 102950 | 53248 | 165 | 46 | 103115 |
| direct | approval and handoff | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | implementation | 6 | 101023 | 44544 | 3104 | 0 | 104127 |
| direct | browser verification | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | verification and fixes | 0 | 0 | 0 | 0 | 0 | 0 |
| direct | deployment | 0 | — | — | — | — | — |

## Run ledger

Order indicates which route ran first within each pair. Sources are isolated Git bundles. Use the commit in usage.json to inspect a particular revision. A blocked edit has no separate model session.

| Case | Order | Result | Tokens | Seconds | Calls | Receipt | Sources and browser evidence |
|---|---:|---|---:|---:|---:|---:|---|
| app-1-direct build | 2 | Pass | 17478 | 25.5 | 1 | — | [eeac8ee1](app-1-direct/source.bundle) [1440](app-1-direct/build-1440.png) [1440-detail](app-1-direct/build-1440-detail.png) [390](app-1-direct/build-390.png) [390-detail](app-1-direct/build-390-detail.png) |
| app-1-direct edit | 2 | Pass | 17274 | 13.9 | 1 | — | [172e64c2](app-1-direct/source.bundle) [1440](app-1-direct/edit-1440.png) [1440-detail](app-1-direct/edit-1440-detail.png) [390](app-1-direct/edit-390.png) [390-detail](app-1-direct/edit-390-detail.png) |
| app-1-folio build | 1 | Pass | 22477 | 34.0 | 1 | 1 | [11c09d72](app-1-folio/source.bundle) [approval](app-1-folio/build-approval.png) [1440](app-1-folio/build-1440.png) [1440-detail](app-1-folio/build-1440-detail.png) [390](app-1-folio/build-390.png) [390-detail](app-1-folio/build-390-detail.png) |
| app-1-folio edit | 1 | Pass | 18280 | 13.8 | 1 | 2 | [c1490ce2](app-1-folio/source.bundle) [approval](app-1-folio/edit-approval.png) [1440](app-1-folio/edit-1440.png) [1440-detail](app-1-folio/edit-1440-detail.png) [390](app-1-folio/edit-390.png) [390-detail](app-1-folio/edit-390-detail.png) |
| app-2-direct build | 1 | Pass | 17480 | 24.1 | 1 | — | [72e71394](app-2-direct/source.bundle) [1440](app-2-direct/build-1440.png) [1440-detail](app-2-direct/build-1440-detail.png) [390](app-2-direct/build-390.png) [390-detail](app-2-direct/build-390-detail.png) |
| app-2-direct edit | 1 | Pass | 17280 | 11.4 | 1 | — | [004c067f](app-2-direct/source.bundle) [1440](app-2-direct/edit-1440.png) [1440-detail](app-2-direct/edit-1440-detail.png) [390](app-2-direct/edit-390.png) [390-detail](app-2-direct/edit-390-detail.png) |
| app-2-folio build | 2 | Pass | 22388 | 33.7 | 1 | 1 | [acc8fb3f](app-2-folio/source.bundle) [approval](app-2-folio/build-approval.png) [1440](app-2-folio/build-1440.png) [1440-detail](app-2-folio/build-1440-detail.png) [390](app-2-folio/build-390.png) [390-detail](app-2-folio/build-390-detail.png) |
| app-2-folio edit | 2 | Pass | 18112 | 14.2 | 1 | 2 | [97f04296](app-2-folio/source.bundle) [approval](app-2-folio/edit-approval.png) [1440](app-2-folio/edit-1440.png) [1440-detail](app-2-folio/edit-1440-detail.png) [390](app-2-folio/edit-390.png) [390-detail](app-2-folio/edit-390-detail.png) |
| app-3-direct build | 2 | Pass | 17469 | 22.6 | 1 | — | [05089099](app-3-direct/source.bundle) [1440](app-3-direct/build-1440.png) [1440-detail](app-3-direct/build-1440-detail.png) [390](app-3-direct/build-390.png) [390-detail](app-3-direct/build-390-detail.png) |
| app-3-direct edit | 2 | Pass | 17263 | 12.4 | 1 | — | [cc5973b5](app-3-direct/source.bundle) [1440](app-3-direct/edit-1440.png) [1440-detail](app-3-direct/edit-1440-detail.png) [390](app-3-direct/edit-390.png) [390-detail](app-3-direct/edit-390-detail.png) |
| app-3-folio build | 1 | Pass | 22310 | 30.8 | 1 | 1 | [66fab275](app-3-folio/source.bundle) [approval](app-3-folio/build-approval.png) [1440](app-3-folio/build-1440.png) [1440-detail](app-3-folio/build-1440-detail.png) [390](app-3-folio/build-390.png) [390-detail](app-3-folio/build-390-detail.png) |
| app-3-folio edit | 1 | Pass | 17949 | 13.0 | 1 | 2 | [311a61d3](app-3-folio/source.bundle) [approval](app-3-folio/edit-approval.png) [1440](app-3-folio/edit-1440.png) [1440-detail](app-3-folio/edit-1440-detail.png) [390](app-3-folio/edit-390.png) [390-detail](app-3-folio/edit-390-detail.png) |
| site-1-direct build | 2 | Pass | 17219 | 21.0 | 1 | — | [a81e3d10](site-1-direct/source.bundle) [1440](site-1-direct/build-1440.png) [1440-detail](site-1-direct/build-1440-detail.png) [390](site-1-direct/build-390.png) [390-detail](site-1-direct/build-390-detail.png) |
| site-1-direct edit | 2 | Pass | 17108 | 10.8 | 1 | — | [de92eb8a](site-1-direct/source.bundle) [1440](site-1-direct/edit-1440.png) [1440-detail](site-1-direct/edit-1440-detail.png) [390](site-1-direct/edit-390.png) [390-detail](site-1-direct/edit-390-detail.png) |
| site-1-folio build | 1 | Pass | 22079 | 25.4 | 1 | 1 | [0d352064](site-1-folio/source.bundle) [approval](site-1-folio/build-approval.png) [1440](site-1-folio/build-1440.png) [1440-detail](site-1-folio/build-1440-detail.png) [390](site-1-folio/build-390.png) [390-detail](site-1-folio/build-390-detail.png) |
| site-1-folio edit | 1 | Pass | 17724 | 14.5 | 1 | 2 | [878be309](site-1-folio/source.bundle) [approval](site-1-folio/edit-approval.png) [1440](site-1-folio/edit-1440.png) [1440-detail](site-1-folio/edit-1440-detail.png) [390](site-1-folio/edit-390.png) [390-detail](site-1-folio/edit-390-detail.png) |
| site-2-direct build | 1 | Pass | 17263 | 24.0 | 1 | — | [060c3e41](site-2-direct/source.bundle) [1440](site-2-direct/build-1440.png) [1440-detail](site-2-direct/build-1440-detail.png) [390](site-2-direct/build-390.png) [390-detail](site-2-direct/build-390-detail.png) |
| site-2-direct edit | 1 | Pass | 17094 | 12.3 | 1 | — | [cf358510](site-2-direct/source.bundle) [1440](site-2-direct/edit-1440.png) [1440-detail](site-2-direct/edit-1440-detail.png) [390](site-2-direct/edit-390.png) [390-detail](site-2-direct/edit-390-detail.png) |
| site-2-folio build | 2 | Pass | 22197 | 24.1 | 1 | 1 | [5728360b](site-2-folio/source.bundle) [approval](site-2-folio/build-approval.png) [1440](site-2-folio/build-1440.png) [1440-detail](site-2-folio/build-1440-detail.png) [390](site-2-folio/build-390.png) [390-detail](site-2-folio/build-390-detail.png) |
| site-2-folio edit | 2 | Pass | 17894 | 12.3 | 1 | 2 | [524835ce](site-2-folio/source.bundle) [approval](site-2-folio/edit-approval.png) [1440](site-2-folio/edit-1440.png) [1440-detail](site-2-folio/edit-1440-detail.png) [390](site-2-folio/edit-390.png) [390-detail](site-2-folio/edit-390-detail.png) |
| site-3-direct build | 2 | Pass | 17218 | 25.9 | 1 | — | [b33f9b14](site-3-direct/source.bundle) [1440](site-3-direct/build-1440.png) [1440-detail](site-3-direct/build-1440-detail.png) [390](site-3-direct/build-390.png) [390-detail](site-3-direct/build-390-detail.png) |
| site-3-direct edit | 2 | Pass | 17096 | 14.6 | 1 | — | [96b3ad8e](site-3-direct/source.bundle) [1440](site-3-direct/edit-1440.png) [1440-detail](site-3-direct/edit-1440-detail.png) [390](site-3-direct/edit-390.png) [390-detail](site-3-direct/edit-390-detail.png) |
| site-3-folio build | 1 | Pass | 22061 | 29.4 | 1 | 1 | [59a142a1](site-3-folio/source.bundle) [approval](site-3-folio/build-approval.png) [1440](site-3-folio/build-1440.png) [1440-detail](site-3-folio/build-1440-detail.png) [390](site-3-folio/build-390.png) [390-detail](site-3-folio/build-390-detail.png) |
| site-3-folio edit | 1 | Pass | 17757 | 16.9 | 1 | 2 | [84b293af](site-3-folio/source.bundle) [approval](site-3-folio/edit-approval.png) [1440](site-3-folio/edit-1440.png) [1440-detail](site-3-folio/edit-1440-detail.png) [390](site-3-folio/edit-390.png) [390-detail](site-3-folio/edit-390-detail.png) |
