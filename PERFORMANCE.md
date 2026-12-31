# Folio performance and Codex CLI results

**Historical comparison before the [Blood merge](BLOOD.md).** Both branches beat the original direct baseline by more than 25% in three matched pairs per brief. Blood saved 11 tokens on the median site build and used eight more on the app. Main had lower local patch and edit latency. See the [full site and Blender benchmark](FULL-BENCHMARK.md) for the later batching results.

## What changed

The previous Blood pilot spent 18,284 tokens building the site and 18,558 on the app. Even a title change cost 16,826–16,840 tokens. A one-word probe took 9,124 input tokens after excluding unused skills, compared with roughly 16,500 with the previous settings. The large repeated cost came from the session context. Folio also sends a schema and generates structured design JSON. Both branches sent identical token counts on the first attempt for a given brief.

For isolated generation, the driver disables plugins, shell tools and locally discovered skills per call. It leaves interactive Codex settings alone. Exact text changes use a revision-checked selector and one patch. For bursts of MCP calls the server updates the presence timestamp at most once per second. The reviewer sees contact time to the second and the two-minute presence indicator remains in place.

A previous preview timeout occurred when the browser blocked Blood WebAssembly compilation and the heading never appeared. The local preview policy permits WebAssembly, reports policy violations and page exceptions and bounds animation waits. The test still checks the heading, interaction and motion behavior. No timeouts occurred in these trials.

## Measured results

Codex CLI 0.180.0-alpha.5.1, gpt-6.3-astra, low effort, Chromium 159.0.8154.113, local previews. Medians include retries. Combined medians use the sum of each pair's build and edit.

| Work | Main tokens | Blood tokens | Direct tokens | Main saved | Blood saved |
|---|---:|---:|---:|---:|---:|
| Site build | 10,887 | 10,876 | 17,262 | 36.93% | 36.99% |
| App build after form guidance | 11,291 | 11,299 | 17,474 | 35.38% | 35.34% |
| Site title edit | 0 | 0 | 17,100 | 100% | 100% |
| App title edit | 0 | 0 | 17,270 | 100% | 100% |
| Site build and edit | 10,887 | 10,876 | 34,362 | 68.32% | 68.35% |
| App build and edit | 11,291 | 11,299 | 34,744 | 67.50% | 67.48% |

Across these six complete workflows, main used 66,522 tokens, Blood 66,482 and direct 207,363. Blood used 40.5% fewer site build tokens and 39.1% fewer app build tokens than its older single-pair pilot. The pilot is a historical reference.

**Control for the CLI settings.** With reduced context also applied to direct generation, its site and app builds took 9,837 and 10,078 tokens. Blood used 10.5% and 12.5% more for those paired builds. Including the title edits, Blood saved 44.3% and 43.2% in those pairs. Each reduced-context control has only one pair per brief. The 25% build result depends on the original fixed direct baseline. Free-form changes may still require a model call.

- [Initial site and app run](evidence/speed/first.json) at main `86ce900` and Blood `1be770f` passed all 40 tasks and used 403,405 tokens. Main retried two app builds after validation rejected padding and an extra email field property. Its initial app median was 23,332 tokens versus 11,127 on Blood and 17,465 direct. These failures are included in the ledger.
- [App rerun](evidence/speed/forms.json) at main `bd1de3b` and Blood `81ca86a` passed all 20 tasks without retries and used 191,856 tokens. Both branches received the same clarification of allowed input fields, generated email semantics, spacing and breakpoint keys. The site prompt was unchanged.
- All 44 model calls in the two comparisons were metered, totaling 595,261 tokens including the controls and retries. Separate diagnostic probes consumed 24,775 tokens. Three standalone CLI smoke attempts used another 30,767 tokens. The first two failed validation and the third saved a draft, accepted a local edit and rejected a stale edit. The benchmark uses a separate driver. Screenshots and Git bundles are in the local reports under `.local/evidence/benchmark/meter-speed-CUJKJP` and `.local/evidence/benchmark/meter-speed-38uoZK`.

## Latency

The 50 ms target is met for connected local reads and patches in this test. The 3D showroom test measures loopback HTTP, MCP handling, design validation and SQLite persistence. Each row has one initial operation and 50 warm samples per implementation, except project creation which is measured once. Read and patch together include exact instruction parsing. These are local measurements on this machine.

| Operation in ms | [Main](evidence/speed/main.json) | [Blood](evidence/speed/blood.json) |
|---|---:|---:|
| First create | 30.06 | 43.31 |
| Full read p95 | 2.32 | 2.52 |
| Node read p95 | 2.52 | 1.86 |
| Project patch p95 | 9.91 | 15.18 |
| Exact edit p50 | 8.24 | 12.89 |
| Exact edit p95 | 9.59 | 15.89 |
| Exact edit maximum | 21.33 | 26.30 |

Before the presence write change, project patch p95 was [12.48 ms on main](evidence/speed/main-before.json) and [16.90 ms on Blood](evidence/speed/blood-before.json). Node read p95 was 4.86 and 4.52 ms respectively.

**The end-to-end 50 ms target remains unmet.** The full wall clock includes CLI generation, automated reviewer actions, Git, Vite and browser verification. Blood's median site build took 22.62 seconds, including 20.37 seconds in Codex. Its app build took 28.92 seconds, including 25.99 seconds in Codex. The complete approved edits took 2.11 and 2.79 seconds. Main took 21.91 and 29.11 seconds for builds and 2.06 and 2.65 seconds for edits. The ledgers retain wall time in `ms`, individual model durations in `calls`, connected exact-edit time in `localEditMs` and MCP durations in `events`.

## Use the optimized workflow

Start Folio as described in [README.md](README.md). In another PowerShell terminal in the same checkout, pass a brief on standard input. A new ID invokes one read-only Codex CLI session and submits the resulting draft over loopback MCP. The command reads the agent credential from the configured Folio data directory. It does not approve, publish or overwrite a project. The reviewer still controls the build.

```powershell
'Create a single home page with a title "Morning Calm" in dark ink on cream, plus a short welcome sentence. No links or interactions.' | npm.cmd run draft -- sample
'Change home title "Morning Calm" to "Evening Calm".' | npm.cmd run draft -- sample a 1
```

The edit arguments are project ID, variant ID and current revision. Use the actual screen and node IDs in the sentence. The local grammar accepts a single quoted replacement. It checks the revision, node type and previous text, then submits one JSON Pointer at the same base revision. A mismatch stops the operation. For other instructions use the normal interactive design workflow. The draft command reports model tokens and elapsed milliseconds from the connected MCP call through save. Process startup and MCP initialization are outside that interval.

## Repeat the comparison

Build both checkouts first. Use a trusted checkout for `FOLIO_COMPARE_DIR` because the runner loads its server and writer modules. Both routes use their own board bundles, generated code and fixture sources. Omit the variable for a single checkout. Use Node 26, a signed-in Codex CLI and a Chromium browser as in [the original benchmark](BENCHMARK.md). Reserve ports 4320, 4390–4409 and 4472. Each full comparison uses 28 model sessions before retries. The app-only run uses 14.

```powershell
npm.cmd run build
npm.cmd run benchmark:latency
$env:FOLIO_COMPARE_DIR = (Resolve-Path -LiteralPath .local/blood-lab).Path
Push-Location -LiteralPath $env:FOLIO_COMPARE_DIR
npm.cmd run build
npm.cmd run benchmark:latency
Pop-Location
node --import tsx scripts/benchmark/runner.ts speed 3
$env:FOLIO_BRIEF = 'app'
node --import tsx scripts/benchmark/runner.ts speed 3
Remove-Item Env:FOLIO_BRIEF
Remove-Item Env:FOLIO_COMPARE_DIR
```

Use the printed run folder with `npm.cmd run benchmark:report -- .local/meter-speed-...`. Keep the raw directories private. The report includes usage events, acceptance checks, screenshots and Git bundles. An interrupted batch can resume with the same settings and folder basename as the third runner argument after preserving any partial directories separately.

In the ledger, `folio` means the launching checkout, `alternate` the second checkout, `direct` the original fixed browser workflow and `lean` a first-pair direct control with the same reduced CLI context. The shared direct baseline is counted once. Each build and follow-up runs in an isolated target, with new browser contexts, alternating order and separate model sessions where needed. The checks cover keyboard, touch, reduced motion, route reloads, layout and behavior. Folio also requires approval, a revision-pinned handoff and a receipt. Model input includes cached tokens and output includes reasoning. Billing and deployment are unmeasured.
