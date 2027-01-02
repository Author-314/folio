# Folio in Blood

Main integrates the Blood runtime from `255a623` with the CLI optimizations in `af1b7bc`. No model provider is required for this build.

## Promotion comparison

Three Codex CLI rounds on the same runner covered the animated publication and reservation app, each followed by a title change. All 36 primary tasks and four supplementary controls passed. Totals below include the original direct CLI context and the same reduced generation context on both Folio backends. The direct control with reduced context used 39,359 tokens in round one. [Usage ledger](evidence/blood/promotion.json) includes model calls, checks and wall times.

| Workflow | Round 1 | Round 2 | Round 3 | Tokens |
|---|---:|---:|---:|---:|
| Previous main | 21,673 | 21,728 | 21,763 | 65,164 |
| Blood | 21,628 | 21,606 | 21,800 | 65,034 |
| Direct | 69,005 | 69,179 | 69,097 | 207,281 |

The promotion used the lower observed total. The 130-token difference (0.20%) is small enough to be generation variability. Both implementations used the same prompt inputs. Earlier trials in PERFORMANCE.md predate this merge.

## Run locally

Use Node 26, [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and LLVM 20.1.8. For a fresh worktree, run `npm.cmd ci`, set `BLOOD_BIN` to the absolute compiler path and set `BLOOD_CC` and `BLOOD_WASM_LD` to Clang and wasm-ld. The build also recognizes the tools on PATH or in `.local/blood/bin` and `.local/llvm/bin`. See the [Windows guide](https://github.com/anomalyco/blood/blob/v0.0.28/docs/windows-bootstrap.md) and [Wasm targets](https://github.com/anomalyco/blood/blob/v0.0.28/docs/targets.md).

For an isolated second board, run from the repository root in PowerShell

```powershell
npm.cmd run build
$env:FOLIO_DIR = '.local/blood-demo'
$env:PORT = '4417'
npm.cmd run demo:setup
Get-Content -Raw .local/blood-demo/reviewer.key | Set-Clipboard
npm.cmd start
```

Sign in at [the isolated board](http://127.0.0.1:4417) and clear the clipboard. The SDK endpoint is `/mcp`. Use only the lab's agent key for this board. Stop with Ctrl+C.

Each checkout gets separate compiler stores in the system temporary directory. If a static showroom host sets a Content Security Policy, include `'wasm-unsafe-eval'` in `script-src` so the browser can instantiate the embedded Blood module. The board and benchmark preview already include this directive.

## Where the code runs

- [Workflow](blood/workflow.blood), [validation](blood/validation.blood) and [sync](blood/sync.blood) handle revision history, replay checks, permissions, claims, handoff projection, mapped changes and build receipts. [Access](blood/access.blood), [platform](blood/platform.blood) and [feedback](blood/feedback.blood) run on the server.
- [Draft](blood/draft.blood), [flow](blood/flow.blood), [editor](blood/editor.blood), [review](blood/review.blood) and [preview](blood/preview.blood) drive editing, page reachability, scene creation, review actions, navigation, responsive styles, hotspot selection, animation and camera controls.
- [Build script](scripts/blood.mjs) produces two WebAssembly modules. Generated modules and keys are ignored. The showroom writer includes only the browser module and the browser bindings. The server module carries the SQL and access operations. [Runtime](src/shared/runtime.ts) exchanges JS values through call-scoped integer handles. A throwing import discards the Wasm instance before the next call. SQLite rollback remains in the host transaction.
- TypeScript still handles Node startup, migrations, SQLite bindings, file I/O, Express, MCP, cookies, cryptography, schema and CSS/URL library checks, image conversion, GLB decoding, model HTTP calls, React components and event wiring, Three.js, browser APIs and fixture writers. Some UI state, validation and async orchestration remain in these files. This is a mixed implementation. HTML, CSS, assets, schema versions, SQL migrations and independent test fixtures stay in their original formats.

## Reproduce verification

Run from the repository root with Git, Codex CLI and Brave available. Set `BROWSER_PATH` if needed. For compatibility testing use the v1.1.0 source and an existing v4 demo. Create the baseline once with `git worktree add --detach .local/compat-b4606ea b4606ea`, run `node scripts/blood.mjs` there with the compiler variables above, then run the checks from this root. Pass a different compiled baseline and a v4 data directory with `npm.cmd run test:compat -- <baseline> <data>`. Keep an untouched v4 copy before starting the upgraded board.

```powershell
npm.cmd test
npm.cmd run test:compat
npm.cmd run test:e2e
npm.cmd run test:showroom
```

The compiler checks and lints the package. Two pure Blood tests use the VM because the common Wasm linker flag is incompatible with native Windows linking. Vitest, the CLI and the browser exercise the actual compiled modules. The compatibility test opens the source read-only, backs it up, copies assets and compares current reads, historical reads and all three describe responses byte for byte. A fixture receipt is written only to the disposable backup. The original reader stays open on the disposable copy for comparison while the new service migrates to v5. A fresh v4 process must refuse v5. Integrity, foreign keys and unchanged source records are checked.

## Decision

Retain the local branch for review. Keep the original service active. The previous [Codex benchmark](BENCHMARK.md) measured 70,622 tokens for Folio and 69,020 tokens for direct browser work in the provisional four-task rerun. Both passed all four tasks. Those are historical results. The interrupted pilot used a different model and is excluded. Its completed TypeScript attempts consumed 18,555 tokens and the completed direct attempts consumed 6,849. Neither produced an accepted build. No further model runs were made for the port. There is no matched Blood token measurement or isolated rewrite cost, so no savings claim or promotion is warranted.

Verification uses local previews, scripted Codex CLI calls over MCP and deterministic fixture writers. Live staging, autonomous coding by a model and live Ollama inference were not tested.

## Verified on this machine

Blood check and lint passed with zero findings, both VM tests passed, and all 25 Vitest tests passed. The production build completed. Vite warned about Three.js bundle size and ignored Lucide module directives.

- [Alpine run record](evidence/blood/alpine.json) covers Codex CLI discovery, approval, build, a single-line sync, feedback and conflict preservation.
- [Onda run record](evidence/blood/onda.json) covers five routes at two widths, keyboard, click, touch, reduced motion, WebGPU, WebGL, poster fallback and a mapped timeline change.
- The compatibility run exercised two original designs on a version 4 backup. The original checkout reopened the new approval, claim and fixture receipt. The original database retained its revisions, heads and receipts.
