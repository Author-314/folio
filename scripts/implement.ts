import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { git } from "./setup.ts";
import { ask, type Call } from "./benchmark/meter.ts";
import { artifactArgs } from "./agent.ts";
import { batchBriefs, maxBriefs } from "../src/server/batch.ts";

// Only group related, approved briefs from the same trusted workspace.
// Keep the output inert until the developer reviews it.
export function buildBrief(handoff: any): string {
  const brief = handoff?.project?.brief;
  assert(
    handoff?.mode === "build" &&
      handoff.task &&
      handoff.id &&
      Number.isSafeInteger(handoff.rev) &&
      handoff.rev > 0 &&
      typeof brief === "string" &&
      brief.trim(),
    "Expected a build handoff with a nonempty project brief",
  );
  return brief;
}

export async function implementBatch(
  cwd: string,
  briefs: string[],
  calls: Call[],
) {
  const batch = batchBriefs(briefs, (b) => b);
  assert(
    batch.length > 0 && batch.length === briefs.length,
    "Expected 1–4 distinct briefs within 16,000 characters",
  );
  const task = batch.map((item) => item.brief).join("\n\n");
  return ask(
    cwd,
    calls,
    "implementation",
    task,
    "",
    1,
    artifactArgs(),
    "Write complete production-quality compact files from scratch. No tools, markdown, placeholders, commentary or external requests. Output each raw file immediately after a line @@filename exactly as requested. Do not wrap code in fences. Minimize code length without dropping features. All sites are independent, accessible, responsive at 390px and 1440px without horizontal overflow, with reduced-motion support. Each HTML file includes all its own CSS and JS.",
    360000,
  );
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  assert(
    files.length >= 1 && files.length <= maxBriefs,
    "Supply 1–4 trusted build handoff JSON files",
  );
  const briefs = files.map((file) =>
    buildBrief(JSON.parse(readFileSync(file, "utf8"))),
  );
  mkdirSync(".local", { recursive: true });
  const dir = mkdtempSync(resolve(".local", "batch-"));
  console.log(dir);
  git(dir, "init", "-b", "main");
  const calls: Call[] = [];
  try {
    const answer = await implementBatch(dir, briefs, calls);
    writeFileSync(join(dir, "answer.txt"), answer);
  } finally {
    writeFileSync(join(dir, "usage.json"), JSON.stringify(calls, null, 2));
  }
}
