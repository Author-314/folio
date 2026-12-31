# Onda Lighting in Folio

[WebGPU preview](evidence/showroom/preferred.png) · [Inspector](evidence/showroom/editor.png) · [Poster](evidence/showroom/poster.png) · [Receipt](evidence/showroom/receipt.png) · [Run record](evidence/showroom/result.json)

## Open the project

Follow [local setup](README.md#local-setup) with Node 26. Run `npm.cmd run demo:setup` again to add missing demos to an existing installation after backing it up. Setup preserves existing projects, keys and checkout history. Start `npm.cmd run dev`, sign in at [Folio](http://127.0.0.1:4317), and choose **Projects → Onda Lighting**. The editable demo starts unapproved. The recorded approvals and commits below belong to an isolated test repository.

Choose Daylight or Atelier. Both concepts contain the complete flow.

| Page | Direct route | Try this in Play |
|---|---|---|
| Home | `/` | Drag the lamp or use arrow keys. **View collection** opens Gallery. The **Explore Sola** marker goes straight to the product. |
| Gallery | `/gallery` | Select the shade or focus **Inspect the shade** and press Enter. |
| Product detail | `/products/sola` | Choose **Ask about Sola**. |
| Inquiry | `/inquiry` | Try submitting empty, then enter a demo email and question. |
| Confirmation | `/confirmation` | Return home or use the preview history. |

**Play** begins on the current page. **From start** and **Restart** reset the flow. Back and Forward stay inside the selected concept. Demo forms use native validation and discard the input on navigation. No inquiry is sent. Repo routes and declared external destinations show a message inside Folio. Test real integrations separately in the target checkout.

## Edit a design

- Use **Projects** to create a project or change its name and brief. **Pages & flow** manages page names, order, start page, direct-entry pages and destinations. Removing a page requires a replacement. Route edits and link updates commit together. If a shared link would change another concept, retarget it first or split the shared resource. Unreachable pages are flagged. Invalid destinations prevent saving.
- In **Edit**, choose Gallery and select the image. In **Interactions**, set a label and destination, then draw or redraw the area. The box uses percentages of its parent. **Draw desktop override** sets the box for widths of 768 px and above.
- Select an element or page transition, choose a preset or existing timeline, adjust its endpoints and timing, and scrub. Changes to a shared timeline affect every reference. Play supports entry, viewport, click and hover or focus triggers. Reduced motion suppresses animation and spin. Pause stops continuous motion.
- Select the lamp or **Add 3D section**. Adjust objects, materials, camera, lighting, spin and markers in the inspector. The same lazy Three.js adapter handles the board and implementation. It caps the longest drawing-buffer edge at 1600 pixels and pauses offscreen. The poster and labeled marker controls remain available during loading and fallback.
- Models must be self-contained GLB 2.0 files up to 5 MiB with a single static triangle primitive, packed float positions and optional packed unsigned 16/32-bit indices. Limits are 50,000 vertices, 150,000 indices, three model objects and 64 objects per scene. Bake transforms before export. Folio imports geometry, computes normals and applies its own materials. Textures, animation tracks, external resources and custom shaders are unsupported.
- In Blender, join the mesh objects, apply transforms, select the mesh and use File → Export → glTF 2.0 → GLB. Export selected objects only, with materials, animations, cameras, compression and custom properties disabled. In Folio, open Onda Lighting → Daylight in Edit mode, select the scene, click **Import GLB**, adjust position and scale, and save the draft. This adds an object to the scene. Keep the original .blend for editing.

## Connect an agent

Follow [Connect Codex](README.md#connect-codex). Start the agent in the authorized Git checkout. Copy **Brief** into the session. For a brand-new design, use `design` with `op: "describe", full: true`, then `patch` with a fresh ID, base 0 and `/project` plus complete variants. For an existing project, read it first and patch against the current revision. The generated `.local/demo/showroom.json` is a complete create request using a registered poster. The [fixture source](fixtures/showroom.ts) builds it from one brief. Provide the patch alone if needed. Keep credentials, databases and CLI state outside the agent checkout.

[Design v2](design.v2.schema.json) adds project metadata, variant start and order, named screens, actions, hotspots, shared scenes and timelines. Use stable `@pageId` destinations or exact routes. Declare intentionally unmodeled routes in the variant's `outside` list. The demo permits external HTTPS links only to example.com. Assets are immutable, repo-scoped references. Read them with the agent bearer header at the configured origin. Regenerate the schema with `npm.cmd run schema`.

[Design v1](design.schema.json) remains readable. To opt in, open the old design and select **Projects → Enable interactive pages**. The reviewer creates a new revision with page names, order, start screen and declared outside routes. Older approvals and historical reads keep their original document version.

Choose **App root** or **showroom/** before **Approve for build**. The first approval locks the variant and target. The agent calls `tasks`, then `handoff` for the exact task, revision and variant. Use the returned folder and only its resources. Inspect existing routes, components, symlinks and local edits. Recheck the claim, test the commit and submit `record_build` with its SHA, checks, source mappings and preview URL. **Open verified site** uses that URL while its preview server is running. For **Apply updates**, use `changes` against the prior receipt and stop on overlapping edits. Use `report_failure` for conflicts or failed checks.

## Reproduce the checks

```powershell
npm.cmd test
npm.cmd run test:showroom
npm.cmd run test:e2e
```

The showroom suite uses loopback ports 4384 and 4385. See [browser prerequisites](README.md#reproduce-verification). It uses real Codex CLI app-server calls over MCP, Playwright in Brave for review, and a [deterministic fixture writer](scripts/showroom-writer.ts) outside Folio for Git operations. This exercises the supplied design and sync using a scripted client. It does not measure autonomous model generation. A fresh run writes its own evidence and Git checkout under `.local/onda-*`.

The recorded run passed all 17 unit and integration tests and both browser workflows. Daylight completed by mouse, touch and keyboard. Atelier completed by keyboard. The browser reported WebGPU with a non-fallback NVIDIA adapter in preferred mode. Forced WebGL and poster navigation passed. The approved design used WebGL. Both commits passed all five direct routes, inquiry validation and confirmation at 1440 px by keyboard and 390 px by touch with reduced motion.

| Approved revision | Fixture commit | Desktop | Mobile |
|---|---|---|---|
| r4 | `0d18a5f20997e72a4569a5bafd1d08955844f915` | [1440](evidence/showroom/initial-1440.png) | [390](evidence/showroom/initial-390.png) |
| r5 | `6129cbd7ab4f147f3dd7bccb4817e6b4f408dd67` | [1440](evidence/showroom/sync-1440.png) | [390](evidence/showroom/sync-390.png) |

The sync changed only `/timelines/fade/duration` in `showroom/design.json` from 480 to 720 ms. The test checked one insertion and one deletion, scrubbed to 360 ms, verified both receipts and reran all routes. The Alpine regression also passed the approved feedback check and preserved a conflicting local edit.

To replay the [Git bundle](evidence/showroom/onda.bundle) from the Folio root with dependencies installed, use a fresh destination and a free port 4321.

```powershell
git clone --branch main ./evidence/showroom/onda.bundle .local/onda-replay
git -C .local/onda-replay diff HEAD~1 HEAD
node node_modules/vite/bin/vite.js build .local/onda-replay/showroom
node node_modules/vite/bin/vite.js preview .local/onda-replay/showroom --host 127.0.0.1 --port 4321 --strictPort
```

Open [the verified showroom](http://127.0.0.1:4321/). For a standalone clone outside Folio, run `npm.cmd install`, `npm.cmd run build` and `npm.cmd run preview` from its `showroom` directory.
