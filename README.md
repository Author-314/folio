# Whichrev

Whichrev shows the draft you are editing alongside the revision approved for an agent and the revision in the last successful build. **Agent activity** stays below the canvas and the page preview. Expand it with Enter or a click to see timestamps, the active task and available build evidence.

## Windows app

Double-click **Whichrev.exe** on Windows x64 with Microsoft Edge WebView2 Runtime and .NET Framework 4.8. It opens its own window. The embedded interface communicates with a hidden engine over private pipes. No web server, browser tab, console, reviewer login or sample project is needed. Windows account access grants reviewer access. This build is unsigned. The previous public Folio.exe release still opens a browser.

1. Choose **Run Codex**, browse to a trusted local Git project root, enter a coding task and press **Start task**. The first run creates a blank project named after the folder. You can also start from **New canvas**.
2. Whichrev uses your installed, signed-in Codex CLI and your plan. It sends the task to Codex with workspace-write sandboxing and automatic approval review. It does not load your other chats. A task is separate from the MCP approval workflow below. Include relevant requirements in the prompt.
3. **Agent activity** opens during the run. Command categories and results come from the Codex event stream. **Workspace** shows observed source files, including changes made by other processes in the folder during the run. Paths are filtered and deduplicated. The app saves up to 40 automatic entries per project. It discards raw commands, terminal output and messages.
4. **Stop Codex** stops work and leaves edits on disk. Review the diff and checks. A finished turn alone does not certify the change or produce a build receipt.

Designs and history live in `%LOCALAPPDATA%\Whichrev\data`. Keep it private and outside the coding checkout. Previous Folio data stays separate. To reuse an older board, close the old app and agents, make a backup and set `FOLIO_DIR` to its absolute data path. A fresh profile starts empty. The developer web server still requires its reviewer key.

## Automatic Codex activity

The Windows app listens for changes in the signed-in user's local Codex sessions directory, including tasks launched from Codex Desktop and other clients that write compatible rollout files. Click the **Codex** strip to see the workspace name, time, test outcomes and file edits. Tracking starts with the window, works across workspaces and stays separate from the selected design. It never runs a command on behalf of an observed task. **Pause and clear** clears the feed and remembers the setting.

The feed keeps 60 entries in memory. It can restore recent events from active sessions on launch. It excludes conversation content, raw commands, terminal output and patches. Files edited through shell commands may only have a command event. Remote sessions, ephemeral runs and clients without local session logs are outside its scope. Codex log format changes may require an update.

Each Windows project can link to a Figma design or prototype. Select a canvas frame and open **Figma** to save the project and frame links. Links open in the default browser. Changes in the two editors are independent.

Run `node scripts/test-external.mjs` to exercise tracking with a separate signed-in Codex process in a disposable Git folder.

## Watching external MCP clients

The board checks for changes once a second while visible. **Integration** records saved drafts, approval, claim, completion and blockers. **Agent report** marks file edits and checks declared by the current writer. Whichrev cannot see a client's private reasoning, terminal or unreported local changes. MCP presence means recent traffic. Silence never fails a task.

After `handoff`, use `folio` → `design` with the same `id`, `variant`, `rev` and `task`. For example, replace the sample identifiers with the current claim.

```json
{"op":"progress","id":"alpine","variant":"a","rev":2,"task":"texample","event":{"kind":"changed","file":"src/Home.tsx"}}
```

For a check, replace `event` with `{"kind":"testing","check":"browser"}`, then send `passed` or `failed` as the kind when the check finishes. Checks can be `build`, `lint`, `types`, `unit`, `browser`, `desktop`, `mobile` or `accessibility`. Report only public relative source paths. Skip sensitive files, keys, logs, private names and paths the schema rejects. Each call records one observation. The board shows up to 40 recent entries for the current task and project drafts, newest first. It retains at most 40 draft and progress notes per project alongside the existing approval audit.

Both HTTP and stdio accept these reports. Clients that omit them still show saved drafts and task transitions. Progress cannot approve, supersede or complete a task. Finish with `record_build` after verifying the commit, or `report_failure` with a short safe summary. Receipt checks and failure details remain separate from the timeline.

If activity stops, return to the visible tab and check **Agent setup** and the data directory. A connection warning means the board is retrying. On reconnect it restores the current history. A newer draft updates the preview unless you have local edits. Use **Reapply edits** or **Discard edits** in that case. Save before manually refreshing the browser.


## Connect an AI agent

Install and sign in to your chosen client separately. Close it before changing its configuration. In Whichrev, open **Connect agent** (or **Agent active**), choose a client and press **Connect agent** in the dialog. This registers a user-level local MCP server named `folio`. Pick only clients you trust with your designs. Registration applies across the client's projects. The client may prompt you to enable the server or approve tools. Restart it after installation.

After upgrading, check the command path under **Manual installation** and update any existing folio registration to the new engine path.

The installer backs up an existing file next to it with a unique `.bak` suffix. Keep these backups private because other client settings may contain secrets. It preserves unrelated settings and refuses conflicting Folio entries. For JSON with comments, custom profile paths, older Antigravity versions or managed clients use **Manual installation** and check the settings location in the client. Remove a previous HTTP registration before switching transports. To disconnect, remove only the `folio` entry in that client and restart it.

### One prompt after registration

Open the agent in the intended coding checkout, excluding Folio's private data directory. Use **Copy instructions** in the setup dialog or paste the following with your actual brief.

> Use folio MCP. Call design with op tasks. Keep eligible batch items within my request together in this session. For each task, verify the checkout, claim with handoff, implement all approved screens, report changed files and checks with progress, test, commit and record_build before the next handoff. Otherwise call describe with focus pages and create a draft on one blank canvas. Name each design and screen, choose appropriate screen.frame sizes and positions, and connect the full flow with @pageId links. Wait for my approval. Never request reviewer credentials. My brief is a ceramic workshop portfolio with an exhibition, gallery and booking flow.

Review the draft in Whichrev and choose **Approve for build** when ready. Approval remains a human step. If the client has ended its turn, use the queued task's copy button to resume. A prompt alone cannot grant client permissions, install an AI application or silently approve work.

### Automatic batching in Whichrev

Version 1.1.0 includes the same brief grouping logic as the source generator. Existing stdio and HTTP clients receive it after restarting Folio and the client. No extra install, provider key or switch is needed. The client must allow the Folio tool.

Call `design` with `{"op":"tasks"}` to get the usual queue. When two to four consecutive first builds qualify, the response also includes `batch.items` with paired task IDs and approved briefs plus a shared instruction. Folio reads the approved snapshots even if there are newer drafts. It stops at a target change, sync, missing or repeated brief, or 16,000 combined characters. An active checkout claim or a project-specific query disables grouping. A single approved design already includes its connected screens together in the handoff.

Keep the briefs in one model session. Only process the work the user requested. Check out and claim each revision individually, stop on conflicts and keep separate evidence. Reading the batch never claims tasks or grants permission to edit. The connected client controls model calls and may request tool confirmation. The earlier 37% result measured one Codex generation versus two separate generations. Savings depend on how the client uses the batch.

### Design on a blank canvas

Choose **New canvas** or **Projects → Create project**. No placeholder screen is created. To give a connected agent the current project ID, revision and directions, use **Brief → Copy instructions**.

- **Add frame** creates a screen in the selected design. **New design** starts another option on the same canvas. Frames have independent names, routes, dimensions and coordinates. Select a frame and use **Frame settings** to change it. Drag a frame to move it or drag the background to pan. Scroll to zoom and use **Fit canvas** to see all designs.
- Select the source frame, choose **Connect**, enter the link text and pick a destination within that design. Use **Edit → Pages & flow** to choose the start page, change routes or retarget links. Use **Play** to navigate at each screen's own size. Desktop and mobile previews are optional overrides. **Canvas** returns to the overview after saving edits.
- Choose **Edit** for the design you want to approve. Approval covers that design's screens together. Alternative designs stay separate. Play simulates interactions. A working deployment still requires implementation and verification in the target project.

Agents can create a blank project with a base-zero patch setting only `/project` to a name and brief. Add a complete named variant at `/variants/<id>` with `start`, `order` and `screens`. Give each screen a name, route, root, nodes and a frame such as `{"x":-80,"y":40,"w":713,"h":610}`. Coordinates are integer pixels within ±1,000,000. Width accepts 1–16,384 and height 1–32,768. Link nodes use `{"t":"link","text":"Plan your visit","to":"@visit"}`. Put all connected screens in one variant and submit them together. Older designs without frames retain their existing previews.

[Desktop canvas](evidence/windows/canvas.png) · [Mobile canvas](evidence/windows/canvas-mobile.png)

### Manual installation and troubleshooting

For local stdio clients, merge the JSON from **Manual installation** into the existing `mcpServers` object, or copy the TOML block for Codex. For a form-based client choose **stdio**, name **folio**, command the exact Whichrev.Engine.exe path shown in the dialog, and two separate arguments, `--mcp` and the absolute Folio data directory. No shell, reviewer key or bearer token belongs in these arguments. The process reads the local agent key and shares the board's SQLite data. Keep the EXE and data directory in place. It can run while the board is closed.

Verify using `codex mcp get folio`, `gemini mcp list`, `claude mcp list` or the Antigravity MCP panel. Ask the agent to call `design` with `{"op":"describe","focus":"pages"}` and then `{"op":"tasks"}`. An empty queue is normal before approval. The presence dot reports recent traffic, not a permanent session. If the board stays empty, compare the configured data path with the path printed at launch.

HTTP-only clients can instead use Streamable HTTP at `http://127.0.0.1:4317/mcp` while the board runs. Set Authorization to `Bearer <agent key>` through a secret manager using the contents of `agent.key` from the same directory. Use the exact loopback address. A remote cloud agent cannot reach this endpoint directly. Never expose this port publicly.

### Building the executable

On Windows x64 with the source prerequisites below, PowerShell 7 and .NET Framework 4.8, run `npm.cmd ci` then `npm.cmd run windows`. The build verifies a pinned WebView2 SDK download and outputs `.local/release/Whichrev/Whichrev.exe`. Compare `Get-FileHash .local/release/Whichrev/Whichrev.exe` with `.local/windows/Whichrev.exe.sha256`.

Run `node scripts/test-windows.mjs` for the isolated desktop smoke test. Separately, `node scripts/test-live-codex.mjs` uses the signed-in Codex account to fix a disposable project, observe updates before completion, rerun the tests and verify history after restarting. Only the test harness enables a temporary WebView2 debugging port.

See the [three full site and Blender rounds](FULL-BENCHMARK.md), [earlier Codex CLI results and quick draft command](PERFORMANCE.md) and [original baseline](BENCHMARK.md).

### Batch independent site briefs with Codex CLI

This optional source command explicitly runs one Codex generation for up to four related briefs. It requires the source setup below and an authenticated Codex CLI. Use the automatic MCP queue above for the packaged workflow.

1. Choose self-contained sites whose approved briefs specify all requirements, dependencies and unique output names, for example `@@atlas.html: Build a responsive hiking guide...`. Use the normal interactive workflow for existing code, syncs, visual specifications outside the brief or tasks that need tools.
2. Save each claimed Folio `handoff` JSON result under `.local`. Only combine work with the same trust boundary. Respect the one-active-claim limit per repository. The helper checks the file shape but cannot establish approval or freshness from local JSON.
3. Run `npm.cmd run implement:batch -- .local/atlas.json .local/cast.json`. Only the project briefs go into the prompt. Codex receives up to 16,000 combined characters with a six-minute timeout. The new `.local/batch-*` directory holds `answer.txt` and `usage.json`.
4. Review the generated files before using them. Verify each claim against the live board, apply only to its approved checkout, test, commit and record each build separately. This command never runs generated code or publishes changes.

**[Interactive showroom and setup](SHOWROOM.md)** · [Design v2](design.v2.schema.json) · [3D editor](evidence/showroom/editor.png) · [Desktop](evidence/showroom/sync-1440.png) · [Mobile](evidence/showroom/sync-390.png)

Review two responsive designs, approve an exact revision, and hand it to an external coding agent. Whichrev serves a React board, JSON API and stateless Streamable HTTP MCP endpoint on one loopback origin. SQLite owns history and task state. The coding client owns its checkout and verification.

[Review board](evidence/board.png) · [Mobile preview](evidence/mobile-preview.png) · [Build receipt](evidence/receipt.png) · [Verified site at 1440px](evidence/sync-1440.png) · [390px](evidence/sync-390.png) · [Run record](evidence/result.json)

## Local setup

Tested on Windows with Node 26.14.0, npm 11.21.3, Git 2.56.1, Codex CLI 0.180.0-alpha.5.1, MCP SDK 1.32.3 and Brave. Run PowerShell in the workspace root. The scripts invoke Node directly so the ampersand in the directory name works.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run demo:setup
Get-Content -Raw .local/demo/reviewer.key | Set-Clipboard
npm.cmd start
```

Open [Whichrev](http://127.0.0.1:4317) and paste the key. Clear the clipboard afterward. The local reviewer has maintainer access. Whichrev exchanges the reviewer key for an eight-hour session. SQLite stores only the session digest. The HTTP-only, same-site cookie is scoped to `/api`. Use **Sign out** to invalidate the session. Rotating keys revokes all reviewer sessions. Existing installations prompt for the reviewer key once after upgrading. Use the exact loopback address shown. `dev` builds and serves once. Restart it to rebuild after web changes. `npm.cmd start` serves a previously built bundle.

Setup creates an independent Git checkout at `.local/demo/target`, a starter signup route, image registry, credentials and SQLite database. Repeating setup preserves existing designs and commits. For a fresh project set `$env:FOLIO_DIR = '.local/new-demo'` before setup in each terminal, adjusting the key and target paths below. Add `-- --empty` to setup to skip seeding. The generated `concepts.json` and `showroom.json` files contain the Alpine and Onda patches with local asset references. Rotate both credentials with `npm.cmd run demo:setup -- --rotate`, then sign back in and reload the agent variable.

### Upgrading an existing workspace

Stop the previous Folio server and save a private backup of its data directory, including SQLite files and assets. Install dependencies with `npm.cmd ci`, then start with `npm.cmd run dev`. The backend applies outstanding SQL migrations together and refuses databases newer than the application. Run one server per data directory. SQLite v5 indexes the existing task log by project. Restart all stdio clients on the same build. Earlier versions refuse v5. To roll back, stop all processes and restore the pre-upgrade backup with its matching executable. Changes after that backup will be absent.

**Local trust boundary.** Keep the data directory private and outside the coding agent's authorized checkout. Its key files, database and CLI scratch files are excluded from Git. Use one trusted local account and one writer per checkout. Anyone with unrestricted access to the reviewer key or database can act as reviewer. The service validates agent-reported evidence and mappings. It cannot attest to a remote commit independently.

## Optional HTTP setup for Codex from source

With Whichrev running, use a second terminal at the workspace root.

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

For structured research, start a local Ollama service with a model supporting JSON schema, then set `$env:FOLIO_MODEL` to its installed name before starting Whichrev. **Run Ollama** sends eligible evidence to the loopback chat endpoint only. A verified gap requires supplied verification evidence. Maintainers must check that evidence and the generated claims. Interrupted runs are marked failed on restart and can be retried. Live Ollama was unavailable during verification. The tests use a controlled model response and also run both offline paths.

## Reproduce verification

```powershell
npm.cmd test
npm.cmd run test:e2e
```

The suite uses ports 4382 and 4383. Set `BROWSER_PATH` to a Chromium executable if Brave is installed elsewhere, or run `node node_modules/playwright/cli.js install chromium` for the fallback. Allow loopback networking. The CLI uses a separate config for each test run. No model sign-in is required for this protocol check.

The end-to-end test creates fresh data and a dedicated Git repository under `.local/run-*`. It uses real Codex CLI MCP calls, Playwright as the reviewer, and a deterministic [Alpine fixture writer](scripts/fixture-writer.ts) for repository changes. The test drives MCP directly and uses no model account. The fixture writer intentionally supports the supplied scenario only. Use a connected coding agent for arbitrary designs.

Expected results include two concepts in one patch, a rejected agent approval, a reboot with queued work, a pinned r2 handoff after r3, a verified initial commit, a one-field r4 delta and one-line source diff, an approved feedback check, a blocked overlap and a preserved concurrent draft, live progress within two seconds, reconnect without duplicate rows and polling shutdown on logout. Screenshots and JSON are saved in each run's evidence directory. The test deliberately leaves an overlapping edit in that isolated checkout.

The [included Git bundle](evidence/alpine.bundle) preserves the clean committed history, including the approved feedback check. To replay it in a fresh folder, stop any site already using port 4320 and run

```powershell
git clone --branch main ./evidence/alpine.bundle .local/replay
git -C .local/replay diff HEAD~2 HEAD~1
node .local/replay/verify-cta.mjs
node .local/replay/server.mjs
```

Open [the implemented site](http://127.0.0.1:4320). The fixture history is independent of the editable demo and the workspace Git repository.
