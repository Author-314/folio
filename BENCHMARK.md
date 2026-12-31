# Folio token benchmark

The [latest Codex CLI comparison](PERFORMANCE.md) met the 25% token target on both branches against the original direct baseline. It includes a reduced-context control and separate local and end-to-end timings.

## Earlier baseline and selector trials

**The earlier runs missed the 25% saving target.** The baseline covered three matched pairs per brief and task. All 24 sessions passed. The authorized rerun covered one new pair per brief, including the follow-up edit. All eight sessions passed. These optimized results are provisional.

| Work | Baseline median Folio / direct | Rerun Folio / direct | Change vs Folio baseline | Rerun savings vs direct | Tokens still needed to cut for 25% |
|---|---:|---:|---:|---:|---:|
| Animated site build | 22,079 / 17,219 | 18,428 / 17,211 | −16.54% | −7.07% | 5,520 |
| Reservation app build | 22,388 / 17,478 | 18,649 / 17,482 | −16.70% | −6.68% | 5,538 |
| Site title edit | 17,757 / 17,096 | 16,780 / 17,049 | −5.50% | +1.58% | 3,994 |
| App title edit | 18,112 / 17,274 | 16,765 / 17,278 | −7.44% | +2.97% | 3,807 |

The four optimized Folio sessions consumed 70,622 tokens versus 69,020 directly, or 2.32% more overall. The changes remain opt-in. No sustained improvement is claimed. The original full responses and approval requirements remain available.

- [Baseline results, ranges and evidence](evidence/benchmark/meter-baseline-mWJhX8/report.md) · [24 session records](evidence/benchmark/meter-baseline-mWJhX8/usage.json)
- [Rerun results and evidence](evidence/benchmark/meter-selector-W1E43Q/report.md) · [8 session records](evidence/benchmark/meter-selector-W1E43Q/usage.json)
- [Excluded calibration and pilot attempts](evidence/benchmark/pilots.json) recorded 155,848 tokens including retries. One interrupted pilot session returned no usage. The end-to-end cost including pilots is therefore incomplete. The pilot exposed an obscured Play toolbar, a local route reload issue and an animation probe issue. After fixes, all four pilot artifacts passed a model-free replay. A later connection reset occurred before inference. The runner resumed the remaining baseline pairs on fresh ports.

## What changed

1. Concept generation was the largest Folio stage at 133,512 tokens across six baseline builds. The model was receiving 16,956 bytes of schema and help from `describe full=true`. The new `describe focus=pages` response supplies a starter patch, node and action guidance, timeline fields and allowed styles in 2,543 bytes. Against baseline pair one, site input fell from 21,435 to 17,601 and app input from 21,467 to 17,633. Output length varied.
2. In separate, fresh edit sessions the runner used `read` with variant, screen and node instead of the whole current document. Against pair one, the site response fell from 3,704 to 453 bytes and app response from 5,856 to 431 bytes. Site input fell from 17,705 to 16,761 and app input from 18,262 to 16,747. These comparisons use newly generated pages. Edit payloads can vary with the first build.
3. The shared runtime and reviewer did not send screenshots, DOM dumps, repeated handoffs or verification logs to the model. Those bytes offer no measured token savings here. The remaining bottleneck is session input. Even a minimal probe recorded 16,517 input tokens. The CLI reported truncating its host skills list. A smaller common session context is the next experiment for both routes. Its effect has not been measured.

## Scope and accounting

The [briefs](scripts/benchmark/briefs.ts) specify one direction each, no external assets, two routes, exact labels, responsive styling and interactions. Tide Press uses a 480 ms entry fade. Clay Club offers exclusive time selection and validated mock email submission. The [browser checks](scripts/benchmark/checks.ts) exercise direct route loading, return links, keyboard at 1440 px, touch and reduced motion at 390 px, title size, palette, fit and network isolation. The visual rubric is mechanical. The screenshots support human review of aesthetics.

The harness starts fresh read-only Codex CLI sessions with GPT-6.3 Astra at low effort. Each route gets its own empty Git checkout and browser contexts. The same brief hash and starter tree must match. Pairs run Folio first, direct first, then Folio first. The two briefs can run concurrently. Direct generates a self-contained HTML file, receives its source for the edit and returns a unique replacement. Folio generates a Design patch. The harness relays MCP operations, drives the browser reviewer, checks the exact revision, and uses the existing React fixture writer with the approved handoff and mapped delta. The model does not independently operate the browser. The writer's historical Onda commit labels are generic fixture metadata. Use the stored SHAs and diffs to inspect the actual projects.

Input plus output is the comparison total. Cached input and reasoning are reported as subsets. Tool sizes measure bytes only. Model retries count toward totals. Automated approvals appear as actions. No human intervention occurred inside the completed test pairs. Wall times include local queueing. The subscription supplied no per-request bill. No online staging target was configured. Local previews ran on loopback and closed after testing. Deployment usage, costs and staging URLs are unavailable.

## Reproduce

Use Node 26, Git, a signed-in Codex CLI with the pinned model available, and Brave or a Chromium executable configured via `BROWSER_PATH`. Work in the Folio root. Reserve port 4320 and ports 4390–4401 for three pairs. Each full three-pair phase uses 24 model sessions before retries. Run only the desired phase.

```powershell
npm.cmd ci
npm.cmd test
codex login status
npm.cmd run benchmark -- baseline 3
npm.cmd run benchmark -- compact 3
npm.cmd run benchmark -- selector 3
```

Baseline supplies both schemas and full reads. Compact changes only the authoring response. Selector adds the targeted edit read. Use count 1 for a short run. Generate the report with the exact directory printed by the runner, for example

```powershell
npm.cmd run benchmark:report -- .local/meter-selector-W1E43Q
```

An interrupted batch can resume with its phase, original count and directory basename as the third argument. Preserve partial directories separately first. Published reports include screenshots and isolated Git bundles. Keep the original `.local` directories private. Clone a source bundle with `git clone --branch main <bundle> <fresh-folder>` and use `git diff HEAD~1 HEAD` to inspect the edit.

For a new project add a case to [briefs.ts](scripts/benchmark/briefs.ts), adapt the route-specific flow and visual checks in [checks.ts](scripts/benchmark/checks.ts), and update the screen IDs, selector and patch assertions in [runner.ts](scripts/benchmark/runner.ts) if the page map changes. Keep common requirements and tests identical across routes. Use dummy data. Run a pilot before scheduling three pairs. Compare only fully metered passing pairs and report failures alongside them.
