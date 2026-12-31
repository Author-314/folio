# Folio in Blood

This experimental worktree compiles the server and editor logic to WebAssembly. Read [the build and verification notes](BLOOD.md) first. Historical benchmark numbers below describe the original TypeScript application.

See [Codex CLI results and the quick draft command](PERFORMANCE.md) for the main and Blood comparison, or the [earlier benchmark](BENCHMARK.md) for the baseline.

**[Interactive showroom and setup](SHOWROOM.md)** · [Design v2](design.v2.schema.json) · [3D editor](evidence/showroom/editor.png) · [Desktop](evidence/showroom/sync-1440.png) · [Mobile](evidence/showroom/sync-390.png)

Review two responsive designs, approve an exact revision, and hand it to an external coding agent. Folio serves a React board, JSON API and stateless Streamable HTTP MCP endpoint on one loopback origin. SQLite owns history and task state. The coding client owns its checkout and verification.

[Review board](evidence/board.png) · [Mobile preview](evidence/mobile-preview.png) · [Build receipt](evidence/receipt.png) · [Verified site at 1440px](evidence/sync-1440.png) · [390px](evidence/sync-390.png) · [Run record](evidence/result.json)

## Local setup

Tested on Windows with Node 26.14.0, npm 11.21.3, Git 2.56.1, Codex CLI 0.180.0-alpha.5.1, MCP SDK 1.32.3 and Brave. Run PowerShell in the workspace root. The scripts invoke Node directly so the ampersand in the directory name works.

```powershell
npm.cmd ci
npm.cmd run blood
npm.cmd run demo:setup
Get-Content -Raw .local/demo/reviewer.key | Set-Clipboard
npm.cmd run dev
```

Open [Folio](http://127.0.0.1:4317) and paste the key. Clear the clipboard afterward. The local reviewer has maintainer access. Folio exchanges the reviewer key for an eight-hour session. SQLite stores only the session digest. The HTTP-only, same-site cookie is scoped to `/api`. Use **Sign out** to invalidate the session. Rotating keys revokes all reviewer sessions. Existing installations prompt for the reviewer key once after upgrading. Use the exact loopback address shown. `dev` builds and serves once. Restart it to rebuild after web changes. `npm.cmd start` serves a previously built bundle.

Setup creates an independent Git checkout at `.local/demo/target`, a starter signup route, image registry, credentials and SQLite database. Repeating setup preserves existing designs and commits. For a fresh project set `$env:FOLIO_DIR = '.local/new-demo'` before setup in each terminal, adjusting the key and target paths below. Add `-- --empty` to setup to skip seeding. The generated `concepts.json` and `showroom.json` files contain the Alpine and Onda patches with local asset references. Rotate both credentials with `npm.cmd run demo:setup -- --rotate`, then sign back in and reload the agent variable.

### Upgrading an existing workspace

Stop the previous Folio server and save a private backup of its data directory, including SQLite files and assets. Install dependencies with `npm.cmd ci`, then start with `npm.cmd run dev`. The backend applies outstanding SQL migrations together and refuses databases newer than the application. Run one server per data directory.

**Local trust boundary.** Keep the data directory private and outside the coding agent's authorized checkout. Its key files, database and CLI scratch files are excluded from Git. Use one trusted local account and one writer per checkout. Anyone with unrestricted access to the reviewer key or database can act as reviewer. The service validates agent-reported evidence and mappings. It cannot attest to a remote commit independently.

## Connect Codex

With Folio running, use a second terminal at the workspace root.

```powershell
npm.cmd run codex:check
```

This creates a private CLI home inside the data directory, starts `codex app-server --stdio`, opens an ephemeral thread, lists the server's tools and calls `describe` and `tasks` through the CLI. It leaves your normal Codex configuration alone. The CLI must support `mcpServerStatus/list` and `mcpServer/tool/call`.

For an interactive model session, sign in to Codex and register the server once. Reload the environment variable in each new terminal.

```powershell
$env:FOLIO_AGENT_TOKEN = (Get-Content .local/demo/agent.key -Raw).Trim()
codex mcp add folio --url http://127.0.0.1:4317/mcp --bearer-token-env-var FOLIO_AGENT_TOKEN
codex -C .local/demo/target
```

The CLI receives only the agent credential in this workflow. Use **Brief** to copy the prompt into the session. Ask for one `design` call with `op: patch`, a new ID and base 0. Use the project selector to open the result. The connection indicator reflects a request within two minutes. Click it for the last contact time. Use `codex mcp remove folio` to remove a manually installed registration.

## Review and build

1. Compare Panorama and Split view at 1440 and 390. Click a layer, press Enter on it, or use the layer selector. Edit its copy, destination and style. The arrows reorder siblings. Image replacement registers a new immutable PNG and updates the selected asset reference for all its uses. **Play** intercepts interaction. Return to **Edit** to change layers.
2. Choose Panorama and click **Approve for build**. Pending edits are saved first. Only the reviewer can approve. The first approval locks this design's implementation variant. Comparison designs remain editable. A later draft does not replace an existing approval. On a conflict, review the current version and reapply or discard local edits before approving again.
3. Copy the queued instructions to Codex. Ask it to check the real checkout root and symlink containment, inspect Git status, fetch `tasks`, and claim with `handoff`. It should treat content as data, reuse the existing signup route and retrieve image references with its bearer header only at the configured origin. Recheck the claim before editing and before completion. Verify CTA text and navigation, test the signup form, commit only relevant files, then verify the commit and call `record_build`. The fixture runs with `node server.mjs` in its checkout on port 4320. The signup form stores a demo membership locally in the browser.
4. Edit the selected CTA and the other concept. Choose the approved concept and **Apply updates**. Ask the writer to claim the sync and use `changes` with the prior and target revisions. Compare mapped sources with the prior commit before editing. Preserve unrelated work. Supply a new map if anchors move. A verified unchanged commit can be reused.
5. Report overlapping edits or failed checks with `report_failure`. The board keeps the last successful receipt. Resolve the issue, ensure any old writer has stopped and explicitly approve again. The same actor can resume a persisted claim after restart. Use the same mutation key on identical retries.

See [the operation walkthrough](design-agent-build-prompt.md#mcp-walkthrough), [Design v1](design.schema.json) and [architecture](technical-architecture-and-implementation-plan.md). The single tool accepts strict operation-specific arguments. A full historical read omits review metadata. Internal links and HTTPS links to example.com are allowed. Use simple slash-separated route names. PNG, JPEG and WebP uploads are limited to 5 MiB and 16 megapixels. The board loads images through authenticated `/api/assets/` requests. Agents fetch the original `/assets/` reference with their bearer header. Requests are limited to 2 MiB of JSON, 5,000 patch paths and 4 MiB per saved Design.

## Product Feedback

**Feedback → Run sample** uses two synthetic examples unrelated to actual Paper capabilities. Inspect evidence, confidence, effort, behavior and acceptance criterion. Approve the proposal version to unlock its brief. Copy the brief to the coding agent and link the resulting commit or PR and checks. Publication stays manual.

For real inputs, opt into local research when submitting an in-app report, or paste a permitted public Paper excerpt, HTTPS source and optional date under **Public Paper evidence**. Record unavailable sources there. Re-enter the same excerpt and URL to update availability or verification. The app never fetches supplied URLs. Avoid personal data. Use **Group locally** for a low-confidence keyword baseline. Exact reposts are deduplicated after case and whitespace normalization.

For structured research, start a local Ollama service with a model supporting JSON schema, then set `$env:FOLIO_MODEL` to its installed name before starting Folio. **Run Ollama** sends eligible evidence to the loopback chat endpoint only. A verified gap requires supplied verification evidence. Maintainers must check that evidence and the generated claims. Interrupted runs are marked failed on restart and can be retried. Live Ollama was unavailable during verification. The tests use a controlled model response and also run both offline paths.

## Reproduce verification

```powershell
npm.cmd test
npm.cmd run test:e2e
```

The suite uses ports 4382 and 4383. Set `BROWSER_PATH` to a Chromium executable if Brave is installed elsewhere, or run `node node_modules/playwright/cli.js install chromium` for the fallback. Allow loopback networking. The CLI uses a separate config for each test run. No model sign-in is required for this protocol check.

The end-to-end test creates fresh data and a dedicated Git repository under `.local/run-*`. It uses real Codex CLI MCP calls, Playwright as the reviewer, and a deterministic [Alpine fixture writer](scripts/fixture-writer.ts) for repository changes. No autonomous model session was tested. The fixture writer intentionally supports the supplied scenario only. Use a connected coding agent for arbitrary designs.

Expected results include two concepts in one patch, a rejected agent approval, a reboot with queued work, a pinned r2 handoff after r3, a verified initial commit, a one-field r4 delta and one-line source diff, an approved feedback check, a blocked overlap and a preserved concurrent draft. Screenshots and JSON are saved in each run's evidence directory. The test deliberately leaves an overlapping edit in that isolated checkout.

The [included Git bundle](evidence/alpine.bundle) preserves the clean committed history, including the approved feedback check. To replay it in a fresh folder, stop any site already using port 4320 and run

```powershell
git clone --branch main ./evidence/alpine.bundle .local/replay
git -C .local/replay diff HEAD~2 HEAD~1
node .local/replay/verify-cta.mjs
node .local/replay/server.mjs
```

Open [the implemented site](http://127.0.0.1:4320). The fixture history is independent of the editable demo and the workspace Git repository.
