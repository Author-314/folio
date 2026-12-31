# Field Atlas and Cast & Render with Blender

Three fresh rounds used **37.0% fewer total tokens** for two approved briefs in one session compared with one session per site. Every round cleared 25%. All six Blender exports loaded and the 24 browser checks passed across 12 sites.

| Round | Folio with Blood, one call | Direct, two calls | Saved |
|---|---:|---:|---:|
| 1 | 17,683 | 29,441 | 39.94% |
| 2 | 18,940 | 29,838 | 36.52% |
| 3 | 18,286 | 27,878 | 34.41% |
| Total | 54,909 | 87,157 | 37.00% |

The shared session removed 27,646 input tokens across all rounds. Output fell from 30,533 to 25,931 tokens. Cached input was 13,312 for Folio and 39,936 for direct. Excluding cached input entirely yields 41,597 versus 47,221 tokens, an 11.91% reduction. No dollar or quota savings are inferred. Total CLI time summed across calls fell from 646.5 to 536.2 seconds. Concurrent runs and local rendering time make this different from elapsed project time.

## Method

The earlier template test only asked Codex to write captions. Across three runs the median Blood and direct totals were 9,280 and 9,275 for Field Atlas, then 9,270 and 9,268 for Cast & Render. Those tiny differences give no evidence of a language penalty. Most input tokens were spent on each fresh CLI session.

This test uses the merged Blood runtime on main. For each site the harness starts an isolated board, submits the project over MCP, simulates a reviewer approval in the test database and retrieves the approved brief through MCP. The source command [implement:batch](README.md#batch-independent-site-briefs-with-codex-cli) groups the two briefs in one Codex call. Direct receives the same two briefs in two independent calls, one per site. Both use the same system settings, file instructions, model and low effort, with no generated starter files, shell tools, external lookups or model retries. The per-site brief hashes match. The combined direct prompt would be identical to Folio's combined prompt, so the result measures batching. It does not establish an advantage over direct batching, over another programming language or on a single site.

Each pair includes a new contour map, responsive HTML, CSS, browser logic, a WebGL gallery and a new procedural Blender mesh script. All routes share one alpine photograph and the same Three.js and GLTFLoader bundle. The scripts run in Blender 5.3 after review to produce editable .blend files and GLBs. Local tests use the Folio GLB importer and Brave at 1440 and 390 pixels. They exercise the map and waypoint buttons, saved state after reload, keyboard and pointer rotation, finish changes, a GLB link, horizontal fit and page errors. They do not rate visual quality or prove every interaction. Browser times measure local navigation through asset response, a visible heading or canvas and two animation frames.

Totals count the nine completed Codex CLI implementation calls, including all input (even cached tokens) plus output. They exclude development and setup, local computation, interrupted exploratory controls and any other account activity. The MCP harness and Blender run locally outside Codex. No build receipt or deployment is part of this benchmark. Round one used the merged runtime at f98b90c and rounds two and three used 133fed2 after the Windows packaging changes. The prompt hashes are unchanged. A selector initially matched SVG labels in round one. The verifier was corrected to target buttons and rerun on the original files.

## Reproduce from the source checkout

1. Complete the README setup, sign in to Codex CLI, and run `npm.cmd run benchmark:full`. This starts metered calls. Save the printed directory as `$root`. The six output folders should contain `atlas.html`, `cast.html`, `model.py` and `meter.json`.
2. Review each generated script and site before use. Python run with Blender has your local privileges. Use a fresh background process for each reviewed script. Example for one folder in PowerShell

```powershell
$dir = (Resolve-Path "$root/blood-1").Path
& 'C:\Program Files\blender\blender.exe' -b --factory-startup --disable-autoexec --python-exit-code 1 --python "$dir/model.py" -- $dir
```

3. Set `$env:ATLAS_PHOTO` to a licensed local mountain JPEG and `$env:BROWSER_PATH` to your Chromium browser executable if different from Brave. Run `node --import tsx scripts/benchmark/verify-full.mjs $root`. Inspect each `checks.json` and screenshots. Never publish the raw state folders, which contain test credentials.
4. Sum each route's `calls[].usage.total` across all three rounds. Savings are `100 × (1 – batched / separate)`. See [the ledger](evidence/benchmark/full.json) for the per-call usage, model, hashes, timings, mesh sizes and checks.
