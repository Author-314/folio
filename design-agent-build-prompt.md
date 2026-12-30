# Build an agent-first design workspace

Build an original workspace where someone connects their preferred coding agent over MCP, asks it for design options, edits those options visually, and approves one for implementation. The coding agent builds a working site or app in the user's repository. Later visual edits can be applied to that same code with a small, reviewable diff.

Use the existing repository and its conventions if present. In an empty repo, choose a minimal TypeScript stack with durable storage, a web editor, and a local MCP server. Build the design-to-code workflow first, then add the feedback workflow. Ship both with a reproducible demo. A local setup with one reviewer account, one external coding agent, and one authorized target repo is sufficient for the demo.

## Interface and user workflow

Use an original visual identity and a review-board layout. Put concepts in a horizontal strip, the selected design in a large responsive preview, and edits and build status in a collapsible panel. Provide desktop and mobile previews. Let users select elements to edit copy, links, colors, spacing, and images, and reorder sections. Show connection status and a short setup guide for external coding agents.

1. The reviewer enters a brief and sends it to their connected coding agent, or copies the brief and workspace instructions into the agent's chat if the client has no way to receive the brief. The agent creates two editable concepts in one MCP mutation.
2. The user compares the concepts, selects one, edits it, and clicks **Approve for build**.
3. The connected coding agent receives that exact revision and builds it in the selected repository. It reuses existing components and routes where appropriate and verifies the result before reporting completion.
4. The user makes another visual edit and clicks **Apply updates**. The UI saves the edit and explicitly approves the resulting revision for sync. The agent gets the delta from the last implemented revision to that approved revision, edits the affected code, verifies it, and records the new implemented revision.

Selecting a concept changes the preview. Approval is a separate authenticated action. Show the saved draft, approved, and implemented revision numbers for the selected variant, plus the queued, claimed, blocked, or completed status of its implementation task. When a save or approval conflicts, preserve the unsaved edits and show the latest revision so the reviewer can reconcile them. Show failed checks with enough detail to retry.

## One canonical Design object

Use `design.schema.json`, reproduced at the end of this prompt, as the Draft 2020-12 contract for the canonical Design object. Drive the preview, editor, and handoff from the same content. Use stable node IDs, named variants, ordered children, mobile-first styles, and reusable components. Render text as text. Validate URLs by parsing them against an explicit scheme and origin policy. Allow internal links and permitted HTTPS destinations. Validate CSS property names and parsed values against an allowlist, including after token resolution. Scope preview styling to the preview and apply breakpoints against its viewport width. Resolve images through the asset registry and provide an editor control to select or register a permitted image. Define actions in the Design action registry. Show safe previews of the declared behavior without making writes or submitting data. Implement the real behavior in the target repo.

Bind each design to one authorized target repo at creation. Use a server-configured repo ID and keep the design's `repo` binding immutable. The first approval selects the implementation variant for that design, so later syncs always apply to the same concept and target routes. Other variants remain available for comparison and editing. To deliver another concept or target another repo, create a separate design with its own authorized implementation target. Within a design, key current approvals and build receipts by variant ID. Store those records and implementation tasks separately from immutable content snapshots, and assemble them into the current Design view. Keep an append-only audit history for approvals, task outcomes, and build receipts. For an explicitly historical full read, return the frozen content with empty `approvals` and `builds` maps and indicate that review metadata was omitted. Validate assembled Design views against the same schema.

Commit each content change and its audit entries in one transaction. Increment `rev` for a content change only, and record the authenticated actor ID, JSON Pointer paths, and before and after values. In both audit entries and deltas, omit `old` for an added path and `new` for a removed path. Preserve explicit JSON `null` values. Reject approval of a stale draft and keep previous approval and build references available even after later edits. Retain removed variants' history, prevent reuse of deleted variant IDs, and keep the implementation variant present once approved.

Validate invariants beyond JSON Schema. Require one rooted tree per screen or component definition, with all nodes reachable, exactly one parent per non-root node, valid ordered child IDs, and no child or component-reference cycles. Resolve every asset, token, action, and component ID. Restrict fields and children to node types that render them, and ensure route paths are unambiguous within a variant. Verify source map keys against the approved snapshot and keep their paths repository-relative. The agent resolves the paths against its authorized checkout and checks containment before reading or editing files.

For each sync, compare the selected variant and the transitive closure of the shared components, assets, tokens, and actions it references in the two snapshots. Include reorder operations and added or removed dependencies. Exclude unrelated variant edits and unreferenced shared data. Report provenance from the content audit and attach source locations from the prior build where available. Allow a sync to advance with the same immutable build reference if it produces no repository changes and verification passes.

## One compact MCP tool

Expose one MCP tool named `design`. Use a discriminated input schema keyed by `op`, reject unknown fields for each operation, and validate the same rules on the server. The editor and MCP endpoint share the same mutation logic. Document the transport and client setup, including how to authenticate a reviewer separately from the agent and how agents discover pending tasks. Derive actor and repo access from the authenticated connection. Keep a local demo endpoint on loopback.

| Operation | Contract |
| --- | --- |
| `describe` | Return the schema version, compact operation help, and a minimal example. Accept `full: true` to return the Design schema and supported style properties. |
| `read` | Accept `id` and optional `rev`. Return a summary by default. For narrower reads accept `variant`, optionally `screen`, and optionally `node`, in that order. Accept `full: true` as an alternative to selectors. |
| `patch` | Accept `id`, `base`, a `set` object keyed by JSON Pointer, and optional `remove` paths. `base: 0` creates a new document and publishes revision 1. Resolve its repo from the authenticated workspace context. Initialize empty maps so creation can set individual entries. For an existing design, require `base` to equal the current revision. Treat each `set` value as a whole-value replacement or insertion. Replace arrays by their field path, including to reorder children. Reject root and array-index edits, overlapping pointers, missing parent paths, removals of absent paths, and edits to server-managed fields. Validate the resulting document before committing. |
| `approve` | Accept `id`, `variant`, `rev`, and `mode` (`build` or `sync`). Require an authenticated reviewer and the current content revision. Require no prior build for `build` and a prior build for `sync`. Atomically create an approval and queued task bound to the repo, exact approved revision, and expected prior build receipt, if any. Return the task ID. Agent design-write credentials cannot approve. |
| `tasks` | Accept optional `id` to filter by design. Return authorized queued tasks and the caller's active claims with task ID, repo, variant, target revision, mode, and prior build receipt summary. |
| `handoff` | Accept `id`, `variant`, `rev`, and `task`. Claim the active task for the caller or resume their existing claim. Return the pinned variant content or a reference to it, target routes, reachable dependencies, intended interactions, and the prior build receipt and mappings. |
| `changes` | Accept `id`, `variant`, `task`, `from`, and `to`. Require a claimed sync task and revisions matching its pinned prior build and approval. Return a compact delta with paths, old and new values, actor provenance, and prior source mappings where available. |
| `record_build` | Accept `id`, `variant`, `rev`, `task`, an immutable commit or build `ref`, and passed `checks`. Require `map` for the initial build and whenever mappings change. Preserve the prior map on sync when omitted, and validate the resulting map against the target snapshot. Accept an optional `preview` URL. Atomically complete the active claim and advance the build receipt only if the approval and prior build still match the task. |
| `report_failure` | Accept `id`, `variant`, `rev`, `task`, a `reason` (`conflict` or `check_failed`), and concise `detail`. Require the active claim. Record the blocked outcome and leave the last successful build receipt in place. Allow the reviewer to retry by approving again after resolving the issue. |

Accept an optional `key` on mutations. Scope it to the authenticated caller and operation, return the original result on an identical replay, and reject reuse with different input. Use structured errors with a stable code and the applicable current revision, approval or build reference. A superseded task must fail handoff, delta retrieval, and completion. Recheck task status before editing and again before recording the build. Use one writer per checkout and preserve unrelated user changes. When mapped code has changed since the prior build, inspect the current diff and report an overlap that cannot be safely reconciled. For an interrupted claim, surface the claimant and let the reviewer supersede the task by approving again once the checkout is safe to use.

Keep responses compact and return large assets by authorized reference. Persist tasks so an agent that was disconnected at approval can discover them using `tasks` after reconnecting. Show the reviewer how to ask the client to fetch pending work if it cannot receive notifications. MCP authorization covers the Design workspace. The coding agent uses its existing authorized repository tools for implementation, checks, and build references.

## MCP walkthrough

The examples below are `arguments` objects for `design`. The JSON-RPC wire envelope is:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"design","arguments":{"op":"read","id":"d1"}}}
```

**Create two concepts in one mutation.** The server sets `v: 1`, `id: "d1"`, `rev: 1`, the authorized `repo`, and empty approval and build maps. The fixture repository already has a working `/signup` route.

```json
{"op":"patch","id":"d1","base":0,"set":{
  "/variants/a":{"name":"Editorial","screens":{"home":{"route":"/","root":"hero","nodes":{
    "hero":{"t":"stack","children":["title","cta"],"style":{"gap":"16px","padding":"24px"},"at":{"768":{"padding":"48px"}}},
    "title":{"t":"text","text":"Make room for ideas"},
    "cta":{"t":"link","text":"Get started","to":"/signup"}
  }}}},
  "/variants/b":{"name":"Split","screens":{"home":{"route":"/","root":"hero","nodes":{
    "hero":{"t":"grid","children":["title","cta"],"at":{"768":{"grid-template-columns":"1fr 1fr"}}},
    "title":{"t":"text","text":"Plan your next move"},
    "cta":{"t":"link","text":"Get started","to":"/signup"}
  }}}}
}}
```

**Approve and implement A.** The UI calls `approve` as the reviewer and receives task `t1`. The agent discovers the task, claims it, implements the approved design, and runs checks before calling `record_build`. File names and commit references are illustrative.

```jsonl
{"op":"approve","id":"d1","variant":"a","rev":1,"mode":"build"}
{"op":"tasks","id":"d1"}
{"op":"handoff","id":"d1","variant":"a","rev":1,"task":"t1"}
{"op":"record_build","id":"d1","variant":"a","rev":1,"task":"t1","ref":"1111111111111111111111111111111111111111","map":{"home/cta":{"file":"src/Home.tsx","anchor":"HeroCTA"}},"checks":["build","desktop","mobile"]}
```

**Sync one human edit.** The user changes the CTA and clicks **Apply updates**. The UI saves the patch and approves the resulting revision for task `t2`. The agent claims the task and requests the approved delta from revision 1 to revision 2.

```jsonl
{"op":"patch","id":"d1","base":1,"set":{"/variants/a/screens/home/nodes/cta/text":"Start planning"}}
{"op":"approve","id":"d1","variant":"a","rev":2,"mode":"sync"}
{"op":"handoff","id":"d1","variant":"a","rev":2,"task":"t2"}
{"op":"changes","id":"d1","variant":"a","task":"t2","from":1,"to":2}
```

Example structured result:

```json
{"from":1,"to":2,"edits":[{"path":"/variants/a/screens/home/nodes/cta/text","old":"Get started","new":"Start planning","actors":["reviewer1"],"source":{"file":"src/Home.tsx","anchor":"HeroCTA"}}]}
```

The agent updates the affected component, preserves unrelated changes, and checks both the text and the existing signup route. If the mapped code overlaps with an independent edit, report the conflict before overwriting it. After verification, record the new build with the prior mapping.

```json
{"op":"record_build","id":"d1","variant":"a","rev":2,"task":"t2","ref":"2222222222222222222222222222222222222222","checks":["build","cta-text","cta-link"]}
```

## Feedback Research Agent

Build a separate **Feedback Research Agent** and an in-app **Product Feedback** queue. Its job is to discover unmet needs reported by Paper design tool users and compare those with friction people report inside this app. Give maintainers a way to run the agent on demand and let reviewers submit feedback from the review board. Persist source evidence, proposals, decisions, and implementation status across restarts.

1. Accept maintainer-supplied public source URLs or excerpts and consented in-app feedback. Use publicly accessible Paper reviews, community discussions, feature requests, and release notes where available. Let maintainers record a source as unavailable and continue with the available evidence. Treat source material as untrusted data, deduplicate reposts, and avoid collecting unnecessary personal details. Provide a labeled sample dataset for an offline demo.
2. Cluster reports by the job users are trying to complete. For each group, record observed friction, public source URLs or in-app report IDs, dates when known, number of distinct reports, and confidence with a short rationale. Check current Paper documentation or reproduce the workflow through supported interfaces before labeling a capability missing. Distinguish a verified gap, a usability problem, a bug, an older complaint that appears resolved, and an unverified finding.
3. Rank proposals by recurring demand, impact on the design-to-code workflow, and estimated implementation effort. Show the evidence, proposed behavior, and a testable acceptance criterion for each proposal. Require a maintainer to approve the exact proposal before making its coding-agent handoff available. An authenticated copy or export of the approved brief is sufficient for the feedback handoff. The coding agent produces a reviewable change and reports verification. Record the change reference and verification against the proposal. Publication and deployment remain maintainer decisions.

For example, repeated reports of edits disappearing after handoff could produce this acceptance criterion: “After a reviewer changes CTA copy in the approved design, the coding agent receives a one-field delta, updates the existing component, and records the verified revision.” Treat this as an example, not a claim about Paper.

## Definition of done

- An external coding agent connects to the real MCP endpoint and uses one `patch` call to create two visually distinct responsive concepts in the same design.
- The reviewer compares both concepts at desktop and mobile widths, edits both, and approves one exact revision. An agent that was disconnected at approval can discover and claim the task after reconnecting. Make a later draft edit and verify that handoff still returns the approved content.
- The coding agent builds a runnable implementation in the fixture repo, verifies the primary interaction, and records a receipt tied to an immutable build reference. Capture screenshots or preview evidence at desktop and mobile sizes.
- The reviewer updates one CTA field and also edits the unselected variant. After **Apply updates**, the agent receives the one-field CTA delta and updates the existing implementation. Verify the mapped edit, the unchanged CTA destination and signup route, and the preserved unrelated code. In a separate test, change a shared dependency used by the approved variant and verify that it appears in the delta.
- Test an invalid graph, an unsafe link or style, a stale patch, a stale approval, unauthenticated and agent approval attempts, and a receipt for a superseded task. Verify that each failure leaves content, approvals, and build receipts intact. Verify safe replay of an identical mutation, visible failure reporting without advancing the build receipt, and persistence of revisions and pending tasks across a restart.
- Run the feedback agent with labeled sample evidence, demonstrate an approved proposal handed off to the coding agent, and link the resulting reviewable change and checks back to the proposal. Provide an input path for permitted real sources.
- Ship the schema, connection guide, demo inputs, and exact setup, run, and verification steps. Identify any checks that could not be run and why.

## Full Design JSON Schema

Use the matching `design.schema.json` file and keep this embedded copy in sync. Validate canonical Design documents with a Draft 2020-12 validator. The server also enforces the workspace, graph, URL, style, and task rules described above.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Design v1",
  "description": "The canonical agent-editable design, including review and implementation state.",
  "type": "object",
  "additionalProperties": false,
  "required": ["v", "id", "repo", "rev", "variants", "approvals", "builds"],
  "properties": {
    "v": { "const": 1 },
    "id": { "$ref": "#/$defs/id" },
    "repo": { "$ref": "#/$defs/id", "description": "The server-owned ID of the authorized target repository." },
    "rev": { "$ref": "#/$defs/rev" },
    "variants": {
      "type": "object",
      "minProperties": 1,
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "$ref": "#/$defs/variant" }
    },
    "tokens": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "type": ["string", "number"] }
    },
    "assets": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "type": "string", "minLength": 1 }
    },
    "components": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "$ref": "#/$defs/component" }
    },
    "actions": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "$ref": "#/$defs/action" }
    },
    "approvals": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "$ref": "#/$defs/approval" }
    },
    "builds": {
      "type": "object",
      "propertyNames": { "$ref": "#/$defs/id" },
      "additionalProperties": { "$ref": "#/$defs/build" }
    }
  },
  "$defs": {
    "id": { "type": "string", "pattern": "^[a-z][a-z0-9_-]{0,63}$" },
    "rev": { "type": "integer", "minimum": 1 },
    "repoPath": {
      "type": "string",
      "minLength": 1,
      "description": "A normalized, repository-relative file path. The server checks containment."
    },
    "variant": {
      "type": "object",
      "additionalProperties": false,
      "required": ["name", "screens"],
      "properties": {
        "name": { "type": "string", "minLength": 1 },
        "screens": {
          "type": "object",
          "minProperties": 1,
          "propertyNames": { "$ref": "#/$defs/id" },
          "additionalProperties": { "$ref": "#/$defs/screen" }
        }
      }
    },
    "screen": {
      "type": "object",
      "required": ["route"],
      "properties": { "route": { "type": "string", "pattern": "^/" } },
      "allOf": [{ "$ref": "#/$defs/graph" }],
      "unevaluatedProperties": false
    },
    "component": {
      "allOf": [{ "$ref": "#/$defs/graph" }],
      "unevaluatedProperties": false
    },
    "action": {
      "type": "object",
      "additionalProperties": false,
      "required": ["intent"],
      "properties": {
        "intent": { "type": "string", "minLength": 1, "description": "The user-visible outcome for the preview and implementation handoff." }
      }
    },
    "graph": {
      "type": "object",
      "required": ["root", "nodes"],
      "properties": {
        "root": { "$ref": "#/$defs/id" },
        "nodes": {
          "type": "object",
          "minProperties": 1,
          "propertyNames": { "$ref": "#/$defs/id" },
          "additionalProperties": { "$ref": "#/$defs/node" }
        }
      }
    },
    "node": {
      "type": "object",
      "additionalProperties": false,
      "required": ["t"],
      "properties": {
        "t": {
          "enum": ["box", "stack", "grid", "text", "image", "link", "button", "form", "input", "instance"]
        },
        "children": {
          "type": "array",
          "uniqueItems": true,
          "items": { "$ref": "#/$defs/id" }
        },
        "text": { "type": "string" },
        "asset": { "$ref": "#/$defs/id" },
        "alt": { "type": "string" },
        "to": { "type": "string", "minLength": 1 },
        "action": { "$ref": "#/$defs/id" },
        "component": { "$ref": "#/$defs/id" },
        "label": { "type": "string" },
        "name": { "$ref": "#/$defs/id" },
        "style": { "$ref": "#/$defs/style" },
        "at": {
          "type": "object",
          "propertyNames": { "pattern": "^[1-9][0-9]{0,3}$" },
          "additionalProperties": { "$ref": "#/$defs/style" },
          "description": "Minimum viewport widths in CSS pixels. Apply overrides from narrowest to widest."
        }
      },
      "allOf": [
        { "if": { "properties": { "t": { "const": "text" } } }, "then": { "required": ["text"] } },
        { "if": { "properties": { "t": { "const": "image" } } }, "then": { "required": ["asset", "alt"] } },
        { "if": { "properties": { "t": { "const": "link" } } }, "then": { "required": ["text", "to"] } },
        { "if": { "properties": { "t": { "const": "button" } } }, "then": { "required": ["text", "action"] } },
        { "if": { "properties": { "t": { "const": "form" } } }, "then": { "required": ["action"] } },
        { "if": { "properties": { "t": { "const": "input" } } }, "then": { "required": ["name", "label"] } },
        { "if": { "properties": { "t": { "const": "instance" } } }, "then": { "required": ["component"] } }
      ]
    },
    "style": {
      "type": "object",
      "propertyNames": { "pattern": "^[a-z][a-z0-9-]*$" },
      "additionalProperties": {
        "oneOf": [
          { "type": "string" },
          {
            "type": "object",
            "additionalProperties": false,
            "required": ["token"],
            "properties": { "token": { "$ref": "#/$defs/id" } }
          }
        ]
      },
      "description": "CSS property names mapped to validated CSS values or design token references."
    },
    "approval": {
      "type": "object",
      "additionalProperties": false,
      "required": ["rev", "by"],
      "properties": {
        "rev": { "$ref": "#/$defs/rev" },
        "by": { "type": "string", "minLength": 1 }
      }
    },
    "build": {
      "type": "object",
      "additionalProperties": false,
      "required": ["rev", "ref", "map", "checks"],
      "properties": {
        "rev": { "$ref": "#/$defs/rev" },
        "ref": { "type": "string", "minLength": 1, "description": "Git commit or immutable build reference." },
        "map": {
          "type": "object",
          "propertyNames": { "pattern": "^[a-z][a-z0-9_-]{0,63}/[a-z][a-z0-9_-]{0,63}$" },
          "additionalProperties": {
            "type": "object",
            "additionalProperties": false,
            "required": ["file", "anchor"],
            "properties": {
              "file": { "$ref": "#/$defs/repoPath" },
              "anchor": { "type": "string", "minLength": 1 }
            }
          }
        },
        "checks": {
          "type": "array",
          "minItems": 1,
          "uniqueItems": true,
          "items": { "type": "string", "minLength": 1 }
        },
        "preview": { "type": "string", "format": "uri" }
      }
    }
  }
}
```
