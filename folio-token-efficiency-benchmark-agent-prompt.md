# Build a Folio token-efficiency benchmark agent

Build a benchmark agent that repeatedly tests whether using Folio to design, build, and deploy a site or web app costs fewer AI tokens than starting directly in the browser. Its goal is to make the Folio route cheaper while delivering the same working result. Use [the existing Folio app](README.md), its MCP endpoint, and its approval and build workflow.

## Run the two routes

Start with one brief that specifies the pages, interactions, assets, responsive layouts, and checks the finished site must pass. Use one small multi-page site and one interactive web app. Include a 3D or animated brief when that workflow is available in Folio.

| Route | Steps |
| --- | --- |
| **Folio** | Open Folio, use the connected coding agent to design the project and its pages, and test the design in preview. Have the reviewer approve the exact revision. Build it in the authorized checkout, verify it, record the build receipt, and deploy it to the authorized staging environment. Open the live staging URL and complete the brief's checks. |
| **Direct browser** | In a fresh session, give the agent the identical brief and use the user's normal browser-based build workflow without Folio. Create the site or app from scratch, deploy it to an equivalent staging target, and complete the same checks. |

Run Folio first for the initial comparison. Alternate the order in later pairs to check for order effects. Give each route a fresh model session, browser profile or context, and isolated copy of the same starter project. Use the same model, reasoning settings, brief, assets, starting files, deployment settings, and acceptance tests. Keep each route's work, screenshots, generated assets, and code out of the other route's context. Use throwaway staging projects with dummy data. Use an already authorized online target or request authorization before deploying. If deployment is unavailable, run a paired local preview benchmark and report deployment as unmeasured.

Compare equivalent deliverables. If both routes are asked for one design, include any additional steps Folio requires in its actual total. If the brief asks for two concepts, require both routes to deliver two. Use the same visual rubric and test the same pages, links, forms, and desktop and mobile views. Count work from the initial brief through the verified URL. Track the first build and a later identical edit as separate benchmarks so sync savings remain visible.

## Measure usage and find the expensive steps

Collect actual usage from per-turn or per-request agent session records and from any delegated model calls. Capture input, cached input, and output tokens where provided. Report reasoning tokens separately when available and follow the provider's accounting to avoid double-counting them. Track retries, tool errors, context compaction, and the tokens spent verifying and fixing the result. Record time and operator actions as secondary metrics. If rates are available, calculate billed cost using the model's input, cache, and output rates. Report deployment charges separately.

Break the total down by brief intake, concept generation, design editing, approval and handoff, implementation, browser verification, and deployment. For large tool returns, log the operation and payload size, then check whether the payload entered model context and raised measured usage. Track repeated full-document reads, DOM dumps, screenshots, errors, and re-sent instructions. Use payload size to diagnose suspected waste. Use metered usage for the comparison. When usage logs are incomplete, label the missing steps and withhold a definitive winner.

Store the run settings, per-stage totals, pass/fail results, and artifact links in a reproducible report. Keep credentials and full conversation transcripts out of the report. Show successful and failed attempts, including their spend. Publish median, range, completion rate, and Folio's percentage savings across at least three comparable pairs per benchmark before claiming a sustained improvement.

## Make Folio cheaper and rerun

1. Start with an unchanged baseline. Locate the highest-cost stage that can be improved inside Folio and identify the tool responses, repeated work, or error recovery that drove it.
2. Fix one measured cause at a time. Candidates include smaller default MCP responses, selector-based reads, asset references, patching only changed paths, compact handoff summaries, and targeted browser checks. Keep full data available when the agent explicitly needs it.
3. Rerun the same comparison with fresh state. Confirm the actual token count went down and the same site or app still passes the rubric. Keep a tested change when savings hold across pairs. Revert regressions introduced by the benchmark agent and leave unrelated user work intact.
4. Repeat on the next highest-cost stage. Keep the direct baseline workflow fixed. Include the cost of any extra model the Folio route uses, and preserve approvals, revision history, and build verification during optimization.

Set the initial success target at **25% lower median total tokens for Folio** with the same acceptance results and completion rate as the direct route. Report billed savings where measurable. If the target remains unmet, report the actual gap, the stage that still costs the most, and the changes that were verified.

## Deliverables

Ship a benchmark runner, repeatable briefs and acceptance tests, a usage report for both routes, and a record of each optimization with before-and-after measurements. Include the verified staging URLs when available. Document the exact steps to rerun the benchmark on a new project.
