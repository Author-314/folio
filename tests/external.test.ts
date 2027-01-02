import { test, expect, vi } from "vitest";
import { mkdtempSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ExternalCodex, describeEvent } from "../src/server/external.ts";

test("Codex Desktop events expose operations without conversation content", () => {
  const safe = (item: object) =>
    describeEvent({ type: "item_completed", item }, process.cwd());
  expect(
    safe({
      type: "CommandExecution",
      command: ["node", "--test", "--password=secret"],
      exit_code: 0,
      status: "completed",
      aggregated_output: "1 passed\nprivate output",
    }),
  ).toEqual(["Tests passed"]);
  expect(
    safe({
      type: "FileChange",
      status: "completed",
      changes: {
        [join(process.cwd(), "src", "page.tsx")]: { content: "private diff" },
        ".env": {},
        "secrets.json": {},
        "../other.js": {},
      },
    }),
  ).toEqual(["Edited src/page.tsx"]);
  for (const type of ["Reasoning", "AgentMessage", "UserMessage", "Extension"])
    expect(safe({ type, content: "secret" })).toEqual([]);
});

test("tracks resumed and concurrent sessions, skips reviewers and clears on pause", async () => {
  const dir = mkdtempSync(join(tmpdir(), "whichrev-events-"));
  const meta = (source: unknown) =>
    JSON.stringify({
      type: "session_meta",
      payload: { cwd: process.cwd(), source },
    }) + "\n";
  const evt = (type: string) =>
    JSON.stringify({
      type: "event_msg",
      timestamp: new Date().toISOString(),
      payload: { type },
    }) + "\n";
  const one = join(dir, "rollout-aaa1.jsonl"),
    two = join(dir, "rollout-bbb2.jsonl");
  writeFileSync(one, meta("vscode") + evt("task_started"));
  writeFileSync(
    join(dir, "rollout-ddd4.jsonl"),
    meta({ subagent: { other: "review" } }) + evt("task_started"),
  );
  const monitor = new ExternalCodex(dir);
  monitor.start();
  try {
    expect(monitor.feed.events.length).toBe(1);
    const end = evt("task_complete");
    appendFileSync(one, end.slice(0, 12));
    writeFileSync(two, meta("exec") + evt("task_started"));
    await vi.waitFor(() => expect(monitor.feed.events.length).toBe(2), {
      timeout: 3000,
    });
    appendFileSync(one, end.slice(12));
    await vi.waitFor(() => expect(monitor.feed.events.length).toBe(3), {
      timeout: 3000,
    });
    expect(
      monitor.feed.events
        .filter((e) => e.workspace.endsWith("aaa1"))
        .map((e) => e.text),
    ).toEqual(["Task finished", "Task started"]);
    monitor.pause();
    appendFileSync(two, evt("turn_aborted"));
    monitor.start();
    expect(monitor.feed.events).toEqual([]);
  } finally {
    monitor.pause();
  }
});
