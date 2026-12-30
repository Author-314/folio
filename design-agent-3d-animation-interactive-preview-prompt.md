# Extend Folio for 3D, motion, and interactive site and app previews

Use this companion prompt with [the original build prompt](design-agent-build-prompt.md) and [technical architecture](technical-architecture-and-implementation-plan.md). Extend the existing Folio app. Reuse its React editor, Design service, SQLite revisions, MCP tool, approval flow, and build receipts. The extension should let a coding agent design an entire site or web app, let a reviewer use it in preview, and hand the approved design to the agent for implementation.

## 1. Organize each site or app in a project folder

- Add a **Projects** view where the reviewer can create and name a folder for a site or web app. Each folder contains its brief, concept variants, pages, reusable components, and assets. Show a page list for the selected concept. Make project creation available to the connected agent through the existing Design tool and authorized workspace context.
- A concept is a complete design direction for the project. It contains a start page and designs for every requested page, including the screens a user reaches after taking an action. Give pages stable IDs, readable names, and unique routes within the concept. Reuse headers, navigation, footers, and other shared components across pages.
- From one brief, have the agent produce two complete, editable concepts and a page map. The brief can specify page names, routes, intended flows, and which interactions or sections should use motion or 3D. When pages are unspecified, infer a small set from the user's main goal and show the proposed structure in the project.
- Support creating, renaming, duplicating, and reordering pages in the editor. Keep a route change or page removal atomic with updates to its inbound links. Let the reviewer switch between concepts without mixing their routes, pages, or preview state.
- A project folder in Folio groups design work. On approval, the agent implements it in the authorized repository, using the folder or app root selected by the reviewer. Reuse the repo's route and component conventions and keep edits within that target. Treat each configured target as server-owned context and keep approval and sync bound to it.

## 2. Make the preview behave like the site or app

Provide two modes in the existing preview area. **Edit** selects elements and opens their properties. **Play** activates links, forms, buttons, and touch areas. In Play, let the reviewer start from the first page or the current page, move through the flow, go back and forward, and restart. Keep this history and any demo state inside the preview. Support desktop and mobile frames, keyboard navigation, and touch.

Add an **Interactions** section to the inspector and a project-level **Page flow** view. The reviewer or coding agent can:

- Select an element such as a button, navigation item, image, or card and connect it to another page.
- Draw a touch area over part of an image, illustration, or scene and connect it to a page. Store its position relative to its parent, allow a breakpoint override where needed, give it an accessible label, and render it as a focusable control in Play. Show its boundary in Edit.
- See links between pages, choose or replace a destination, and jump to either end to edit it. Flag missing destinations or unreachable pages. Support deliberate stand-alone pages that are opened directly by route.
- Trigger safe, declarative actions such as opening a dialog, changing a tab, selecting an item, or validating and submitting a demo form. Forms show the next screen or confirmation state using mock data. Preview actions run locally and never submit, charge, authenticate, or write to production systems.

Use the same route and interaction definitions for preview and handoff. Resolve project-internal navigation to the actual destination screen in the selected concept. For routes intentionally provided by the target repo, label them in Folio and explain their preview behavior. Include a way to open the separately verified implementation from a build receipt.

## 3. Author motion and editable 3D

Support ordinary responsive pages, animated 2D sections, and interactive 3D scenes in the same project. Animate the parts that support the brief. Keep ordinary navigation and page text responsive and usable.

### Motion

- Provide editable motion for page transitions and selected elements. Support a small set of triggers including page entry, entering the viewport, click or tap, and hover or focus where appropriate. Include bounded transform and opacity keyframes, easing, delay, and duration. Support reusable presets the agent can apply and the reviewer can tune.
- In Edit, let the reviewer preview or scrub an animation and adjust timing and keyframes. In Play, exercise the declared triggers with pointer, keyboard, and touch input. Honor reduced-motion preferences by using short fades or static states and preserve the same navigation outcomes. Provide a pause control for continuous motion.

### 3D

- Add an editable 3D scene as a section or component on any page. Support a camera, basic lights and materials, primitive objects, and approved self-contained GLB assets. Give scenes and objects stable IDs. Let the agent create a scene from the brief. Let the reviewer select objects and adjust position, rotation, scale, materials, lighting, camera framing, and declared motion through the inspector.
- Support drag or touch orbit where appropriate, selectable objects, and named markers that can run an action or open another page. Pair important 3D interactions with labeled page controls that work with a keyboard and when the scene falls back to a poster. Let users scroll past the scene on touch devices.
- Use a rendering adapter shared across preview paths. Support WebGPU where available for scenes configured to use it, with a WebGL path and a static poster fallback. Keep page text, page links, and primary interactions usable during loading and in fallback mode. Load scenes on demand, bound render resolution and asset complexity, pause offscreen animation, and release rendering resources when a screen unmounts.
- Store scene data and timeline settings in the design. Accept uploaded or authorized assets by immutable reference. Validate supported file types and scene limits. Use built-in effects and declared actions so agent-supplied scenes cannot execute arbitrary scripts or shaders in the editor.

## 4. Extend the canonical Design contract

Keep one canonical Design document per project. The project folder is the UI for its variants, screens, and shared resources. Represent the start screen, destinations, hotspots, motion timelines, and 3D scenes as typed records with stable IDs. Version the schema for the new fields. Support existing Design v1 documents and historical revisions, and document how a reviewer enables new capabilities on an existing project without changing an approved snapshot. Update the schema, types, validation, and examples together.

Validate that links, hotspots, and actions resolve within the selected concept or to an explicitly declared external or existing route. Check responsive hotspot bounds, accessible labels, animation targets, valid finite timing and transforms, scene references, and asset limits. Validate a whole patch before committing it. Store preview session state separately from editable content.

Keep the existing `design` tool and approval permissions. Expose the expanded schema through `describe`. Use `patch` for project, page, interaction, scene, and animation edits. In `handoff`, return the approved page list, start page, route and interaction definitions, required assets, motion and 3D settings, and existing code mappings. Include shared scenes, assets, and timelines in the selected concept's dependency graph. A later change to one destination, keyframe, or scene property should appear in `changes` with its source mapping when available. Require a reviewer to approve the exact revision before the coding agent implements or syncs it.

## 5. Build and verify a complete demo

Use an original interactive product showroom as the fixture. Have the agent design every page in both concepts. A minimal flow is **Home → Gallery → Product detail → Inquiry → Confirmation**. Include a 3D product scene, a page transition, a card or touch area that navigates to detail, and a demo form. Use meaningful content, consistent navigation, and a distinct layout for each concept.

1. Use the external coding agent and live MCP tool to create the project folder and both complete concepts. Open either concept from the Projects view and edit a page, a touch destination, and a scene property.
2. In Play, complete the full flow via touch and keyboard as well as mouse. Verify back, forward, and restart. Confirm that preview interactions stay within the selected concept and that the inquiry uses mock data.
3. Verify desktop and mobile layouts, reduced motion, and the WebGL and poster paths. If WebGPU hardware is available, verify that path too. Record which renderer actually ran.
4. Approve one exact revision. Have the agent implement and verify the full flow in the authorized fixture repo. Check that all implemented routes work, including when opened directly, and record the immutable build and desktop/mobile preview evidence.
5. Change one hotspot destination or one animation timing value after the build. Approve the sync and show that the agent updates the affected route or component with a compact diff. Verify that other pages and the prior build history remain intact.
6. Run the original Folio workflow as a regression check. Deliver the schema, demo project, project and agent setup steps, and results of the route, interaction, motion, and fallback checks.

Start with project folders and Play navigation, then add interaction editing, 2D motion, and 3D scene authoring. Finish by verifying the implementation handoff and sync. Keep each stage runnable in Folio.
