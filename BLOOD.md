# Folio in Blood

This local experiment starts at `b95837031ee66e9ab2af87c9389ad610a32929bc`. The TypeScript checkout had a single untracked request file. The original board, showroom, database, targets and benchmark reports stay in place. No model provider is required for this build.

## Run locally

The existing lab has Node 26, dependencies, [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28) and LLVM 20.1.8 available. For a fresh worktree, run `npm.cmd ci`, set `BLOOD_BIN` to the absolute compiler path and set `BLOOD_CC` and `BLOOD_WASM_LD` to Clang and wasm-ld. The build also recognizes the tools on PATH or in `.local/blood/bin` and `.local/llvm/bin`. See the [Windows guide](https://github.com/anomalyco/blood/blob/v0.0.28/docs/windows-bootstrap.md) and [Wasm targets](https://github.com/anomalyco/blood/blob/v0.0.28/docs/targets.md).

From the parent Folio checkout in PowerShell, run

```powershell
Set-Location -LiteralPath .local/blood-lab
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

Run from the lab with Git, Codex CLI and Brave available. Set `BROWSER_PATH` if needed. The compatibility script accepts paths to the original checkout and its demo directory, and defaults to the parent workspace used here.

```powershell
npm.cmd test
npm.cmd run test:compat -- ../.. ../../.local/demo
npm.cmd run test:e2e
npm.cmd run test:showroom
```

The compiler checks and lints the package. Two pure Blood tests use the VM because the common Wasm linker flag is incompatible with native Windows linking. Vitest, the CLI and the browser exercise the actual compiled modules. The compatibility test opens the source read-only, backs it up, copies assets and compares current reads, historical reads and all three describe responses byte for byte. A fixture receipt is written only to the disposable backup. The original implementation reopens the changed backup. Integrity, foreign keys and unchanged source records are checked.

## Decision

Retain the local branch for review. Keep the original service active. The previous [Codex benchmark](BENCHMARK.md) measured 70,622 tokens for Folio and 69,020 tokens for direct browser work in the provisional four-task rerun. Both passed all four tasks. Those are historical results. The interrupted pilot used a different model and is excluded. Its completed TypeScript attempts consumed 18,555 tokens and the completed direct attempts consumed 6,849. Neither produced an accepted build. No further model runs were made for the port. There is no matched Blood token measurement or isolated rewrite cost, so no savings claim or promotion is warranted.

Verification uses local previews, scripted Codex CLI calls over MCP and deterministic fixture writers. Live staging, autonomous coding by a model and live Ollama inference were not tested.

## Verified on this machine

Blood check and lint passed with zero findings, both VM tests passed, and all 25 Vitest tests passed. The production build completed. Vite warned about Three.js bundle size and ignored Lucide module directives.

- [Alpine run record](evidence/blood/alpine.json) covers Codex CLI discovery, approval, build, a single-line sync, feedback and conflict preservation.
- [Onda run record](evidence/blood/onda.json) covers five routes at two widths, keyboard, click, touch, reduced motion, WebGPU, WebGL, poster fallback and a mapped timeline change.
- The compatibility run exercised two original designs on a version 4 backup. The original checkout reopened the new approval, claim and fixture receipt. The original database retained its revisions, heads and receipts.
