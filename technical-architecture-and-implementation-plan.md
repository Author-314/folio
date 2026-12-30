# Design workspace technical architecture and implementation plan

This plan implements the [build prompt](design-agent-build-prompt.md) against the existing [Design v1 schema](design.schema.json). The workspace currently contains those two files. Start with a local vertical slice that takes one approved concept from the editor to a verified implementation in a separate Git checkout. Keep the reviewer in control of approvals and the external coding agent in control of repository changes.

## Architecture

| Area | Proposed implementation |
| --- | --- |
| Editor | React and TypeScript with Vite. Serve the production bundle and JSON API from the same origin. Keep draft edits in the browser until saved. |
| Application server | One Express process on Node.js 26. Share a typed Design service between the browser API and MCP. Keep feedback in a separate application module. |
| Persistence | SQLite through `node:sqlite`. Use versioned SQL migrations, prepared statements, foreign keys, and short write transactions. The installed Node.js runtime passed an in-memory SQLite transaction check. [Node.js SQLite API](https://nodejs.org/download/docs/latest-v26.x/api/sqlite.html) |
| Validation | Compile `design.schema.json` with Ajv's Draft 2020-12 validator and URI format support. Follow it with domain validation for references and rendering rules. [Ajv JSON Schema support](https://ajv.js.org/json-schema.html#draft-2020-12-breaking) |
| MCP | Use the official TypeScript SDK and Streamable HTTP at `/mcp`. Pin the SDK release after testing it with Codex CLI as the first external client. Use one server and transport instance per request in stateless mode. Keep task state in SQLite. [MCP Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http), [TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk), [Codex MCP setup](https://developers.openai.com/codex/mcp) |
| Verification | Use Vitest for logic and database integration tests, the official MCP client SDK for protocol tests, and Playwright for the review board and fixture implementation at desktop and mobile widths. [Playwright viewport emulation](https://playwright.dev/docs/emulation) |

```mermaid
flowchart LR
    reviewer[Reviewer] --> ui[Review board]
    ui --> api[Browser API]
    agent[External coding agent] --> mcp[MCP endpoint]
    api --> design[Design service]
    mcp --> design
    design --> db[(SQLite)]
    design --> assets[Immutable image files]
    agent --> target[Authorized Git checkout]
    ui --> feedback[Feedback service]
    feedback --> db
    feedback --> research[Research model]
```

Use one package with `src/server` for auth, adapters, migrations, Design, and feedback, `src/shared` for schemas, operation types, and render rules, and `src/web` for the review board. Keep `design.schema.json` at the root. Under `fixtures`, store demo inputs and a starter target app. A demo setup command creates the target checkout and its baseline commit separately from the workspace checkout.

### Identity and boundaries

- A local setup command provisions the reviewer session and a separate revocable agent credential scoped to the configured repo. The browser uses an HTTP-only session cookie with same-origin mutation checks. The coding agent supplies its bearer token through an environment variable. The server derives actor, role, and repo scope from credentials for every request. A maintainer role can be assigned to the local reviewer for the demo.
- Bind to loopback, allow only the configured Host and valid Origin values, and authenticate MCP requests even when a native client omits Origin. Keep credentials out of URLs, logs, and fixture files. [MCP Streamable HTTP security requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http#security--endpoint)
- A repo registration contains a stable ID and a target label. The user configures the agent's authorized checkout independently. The workspace validates source map paths lexically. The agent resolves the repository root, paths, and symlink targets before editing. The workspace collects receipts and evidence, while the agent runs Git, build commands, and verification in its checkout.

### Data model

| Tables | Key records and constraints |
| --- | --- |
| `repos`, `actors`, `repo_access` | Repo identities, reviewer and agent identities, and grants. |
| `designs`, `variant_ids` | Immutable repo ID, current revision, and implementation variant selected at the first approval. Keep a registry of removed variant IDs. |
| `design_revisions`, `design_edits` | Full immutable content snapshots keyed by design ID and revision. Store per-revision JSON Pointer edits with actor and before/after values. Keep the distinction between absent values and JSON null. |
| `approvals`, `implementation_tasks`, `task_events` | Append-only approvals and task history. Track task state, claimant, mode, pinned approval, and expected prior receipt ID. Index pending tasks by repo and enforce at most one active claim per registered checkout. |
| `build_receipts` | Append-only verified receipt records keyed by task, with revision, immutable ref, mapping, checks, and optional preview. Maintain a current receipt pointer per implemented variant. Use the receipt ID for compare-and-set, since multiple receipts can carry the same build ref. |
| `mutation_replays` | Actor, operation, idempotency key, normalized request, and recorded success result. Store the replay record in the same transaction as the mutation. |
| `asset_blobs` | Immutable metadata for uploaded images, backed by files under the app data directory. Associate files with authorized repo access. |
| `feedback_reports`, `research_runs`, `findings`, `proposal_versions`, `proposal_decisions`, `feedback_changes` | Evidence and consent, run history, source-linked findings, immutable proposal versions, approval decisions, and resulting implementation evidence. |

Store Design content as JSON, with relational rows for identity, ordering, permissions, and state transitions. An ordinary full read assembles the current document with review metadata. An explicit historical read assembles frozen content with empty approval and build maps and a response flag explaining why. Keep task state and diagnostics in the API envelope. [SQLite transactions](https://www.sqlite.org/lang_transaction.html)

### Edit, approval, and implementation paths

| Step | What the application does | What keeps it consistent |
| --- | --- | --- |
| Create or edit | `patch` reads the base revision, applies whole-value JSON Pointer edits in memory, validates the candidate, and writes a snapshot and audit entries. | Check the revision in the write transaction. A no-op returns the existing revision. A replay matches the original result even if the head has advanced. |
| Approve | The reviewer API calls `approve` and atomically appends the approval and queued task. Approving for a sync uses the receipt current at approval time. | Require the reviewed revision to equal head. Pin the approval ID and prior receipt ID. Future draft edits leave that approval valid. A newer approval supersedes its previous active task. |
| Claim | The agent calls `tasks` and `handoff`. The service claims the task or returns its existing claim to the same actor. | A conditional claim prevents a second actor from claiming the task. The handoff projects only the approved snapshot and its dependencies, with authorized asset references. |
| Implement | The agent checks the task, works in the selected checkout, and runs the fixture or target project's own checks. For a sync, it retrieves `changes` before editing. | The agent compares mapped code with the prior receipt's commit and checks the current working tree. It preserves unrelated edits and calls `report_failure` for overlap it cannot reconcile or checks it cannot pass. |
| Record | `record_build` validates the mapping and advances the receipt in the same transaction as task completion. | Require the active claim, pinned approval, and unchanged prior receipt ID. On a retry after a commit succeeded, reuse the tested commit and the mutation key. |
| Recover | Show who claimed an interrupted task and let the reviewer explicitly reapprove once the checkout is safe. | Claims persist across restarts. A superseded task cannot advance the receipt. The app's claim only coordinates participating agents, so the demo uses one writer in a dedicated checkout. |

The browser API can expose `POST /api/design` for the shared operations, with reviewer-only approval, plus endpoints for session state, image uploads, and feedback. The MCP endpoint advertises one `design` tool with strict per-operation schemas. Resolve credentials and translate response errors in the adapters. Enforce authorization in the shared service. Return stable errors such as `STALE_REVISION`, `STALE_TASK`, `FORBIDDEN`, and `KEY_REUSED` with the relevant current revision or receipt reference. Keep network requests and agent execution outside database transactions.

### Variant delta and source mappings

1. Load the prior receipt's snapshot and the approved target snapshot by their pinned revision IDs.
2. Project the selected variant from each snapshot. Traverse component instances recursively, then collect referenced assets, styles, tokens, and actions. Keep original JSON Pointers so edits can be traced back to the source document.
3. Diff the two projections. Keep node-level fields as individual edits when possible. Treat ordered children arrays as whole values to represent reorders. Include reachable dependencies added or removed by a reference change and omit unrelated variant edits.
4. Join the result to audit entries between the two revisions. For a dependency that enters the projection without itself changing, attribute the change to the reference that made it reachable. For shared changes, return affected screen instances when known.
5. Attach source mappings from the prior receipt via `screenId/nodeId`. For shared definitions, look up the affected instances and their mappings. Surface missing locations to the agent for inspection. The agent supplies a replacement map when routes or anchors move and preserves the prior map when it remains valid.

For the fixture, prefer stable named component anchors over line numbers. Require checks on the implemented commit before reporting completion, including the route or interaction affected by the change. If the selected projection is unchanged, the agent can verify the existing implementation and record the same commit at the new approved revision.

### Editor and preview

- The review board displays a concept strip, a selectable preview at desktop and mobile widths, and a collapsible inspector with editable properties, task status, and build evidence. Offer keyboard-accessible selection and move-up/move-down controls for reordering, alongside pointer interactions.
- Use a declarative React renderer in a style-isolated preview container. Drive breakpoint overrides from the preview container's width. Render text without HTML injection. Allow internal route links and explicitly permitted HTTPS destinations. Restrict styles to supported properties and parsed values, reject URL-bearing CSS, and validate resolved token values. The preview intercepts links and form interactions to show intent, and can switch to a known internal screen without navigating the editor. Component-instance selection distinguishes the instance from shared content edits.
- Upload permitted raster images and serve them through authenticated references to immutable files. Validate size and file type, then finalize the file before committing its registry reference. Editing an image produces a new asset reference, so an approved snapshot keeps its original image. Include alt text in the inspector. The agent retrieves approved assets with its own scoped credential.
- Store pending inspector changes separately from the last saved revision. **Approve for build** and **Apply updates** save pending edits first, then approve the exact revision returned by that save. If another edit changes head in between, preserve the user's values, show the conflict, and require another explicit approval after reconciliation.
- Show configured agent access and the time of the last authenticated MCP request. Use the brief copy flow for the first client. Once a task is queued, surface a short instruction the user can give the agent to fetch it.

### Feedback research

Build the Product Feedback queue after the design sync workflow passes. The maintainer can start a research run with public evidence excerpts, source links, and opted-in in-app reports. The first release accepts uploaded or pasted evidence with citations and lets the maintainer mark sources unavailable. A verification record links to current documentation or supplied reproduction evidence.

Define a research adapter that receives evidence with stable IDs and returns structured candidate findings and proposals. Use a local Ollama adapter for configured runs and a labeled fixture adapter for an offline demo. Validate the result before persistence. The research adapter has no tools for changing designs, approving proposals, fetching arbitrary URLs, or writing to Git. Reject unknown evidence IDs. Require documented verification before classifying a capability as missing. Rank proposals using distinct report count, impact on design-to-code, and estimated effort. [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs)

Track each run as queued, running, complete, or failed. Resume a queued run or mark an interrupted run failed with a retry action. A maintainer approves one immutable proposal version. Only then enable an authenticated download or copy of its brief, including the acceptance criterion. Let the maintainer link the resulting commit or PR and verification evidence back to that proposal.

## Implementation sequence

| Phase | Build | Exit criterion |
| --- | --- | --- |
| 0. Validate the local stack | Pin Node and an MCP SDK release. Scaffold TypeScript, the web shell, database migrations, a loopback server, and the fixture target app with an existing `/signup` route. | Codex CLI connects with a scoped credential, lists the real tool, and calls `describe`. Local setup and DB migration work on Windows. |
| 1. Ship the Design store | Implement schema and domain validation, repo access, immutable revisions, atomic patching, audit history, structured errors, and idempotency. Wire `read` and `patch` through both adapters. | An external agent writes two concepts in one call. Stale edits, invalid graphs, unsafe styles and links, and unauthorized access fail cleanly. Revision history survives restart. |
| 2. Build the review board | Implement preview primitives, variants, desktop/mobile framing, image registration, inspector controls, ordering, and preserved local drafts on conflict. | In the browser, edit both concepts and verify that each saved change appears in the live preview and canonical read. |
| 3. Complete the initial build | Implement approvals, persisted task discovery and claiming, pinned handoff, build receipts, failure reporting, and review status. Add the fixture verification commands. | Approve while the agent is disconnected, reconnect, claim and implement. Confirm a later draft edit cannot change the task's snapshot. Verify the resulting target at both widths and record a real Git commit. |
| 4. Complete incremental sync | Implement projection, provenance, mapping reuse, stale receipt rejection, and interrupted-claim recovery. Add **Apply updates**. | A CTA edit and an unrelated variant edit yield a single CTA change. The agent updates the already-mapped component while preserving `/signup` and unrelated code. Also verify a shared dependency, a blocked overlap, and a superseded receipt. |
| 5. Add feedback research | Implement consented submissions, real and sample inputs, research runs, evidence-linked review, exact-version approval, and change links. | An offline sample yields a proposal that is approved and handed off. Record a real linked change and its checks. Verify a configured run accepts permitted real evidence. |
| 6. Package the demo | Document setup, client onboarding, review actions, expected results, screenshots, and troubleshooting. Run the full workflow from fresh state on Windows. | A second run using the documented steps reproduces both handoffs, receipts, and feedback provenance without hidden fixture state. |

## Verification and delivery

| Layer | Checks and evidence |
| --- | --- |
| Domain and SQLite | The schema and prompt examples agree. Check graph reachability, cycles, invalid references, CSS/URL policies, stale revision conflicts, replay after restart, no-op saves, and read snapshots. Test simultaneous claims, failure state, and approval/receipt races. |
| MCP protocol | Test handshake, tool discovery, strict arguments, user-versus-agent authorization, task discovery after restart, immutable handoff, and success and failure receipts over HTTP. Capture the external client run separately from the SDK test harness. |
| Playwright | Test preview widths such as 390px and 1440px, compare concepts, keyboard selection and reordering, image replacement, draft conflicts, and the approval and sync controls. Capture the rendered target views and exercise the actual CTA and signup route. |
| Git fixture | Save initial and sync commit IDs. Compare their committed diff to the expected source edit and verify unrelated fixture contents. Introduce a conflicting source edit and confirm the agent reports it without a successful receipt. |
| Feedback | Check exact-version approval, source provenance, unsupported gap claims, malformed research output, restart/retry behavior, and the linked implementation checks. Label synthetic evidence in both the UI and demo instructions. |

Proposed commands are `npm run dev` for local development, `npm run demo:setup` for a fresh demo copy, `npm run test` for domain and protocol checks, and `npm run test:e2e` for browser and fixture checks. The final guide should pin prerequisites, list any research model setup separately, and identify manual external-agent steps and any checks that could not be run.
