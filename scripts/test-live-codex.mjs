import { openApp } from "./windows-test-app.mjs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const cwd = mkdtempSync(join(tmpdir(), "reading-time-"));
execFileSync("git", ["init", "-q"], { cwd });
const file = join(cwd, "minutes.cjs");
writeFileSync(
  file,
  "module.exports = text => Math.floor(text.split(' ').length / 200);\n",
);
const tests = join(cwd, "minutes.test.cjs");
writeFileSync(
  tests,
  `const assert = require('node:assert/strict');
const minutes = require('./minutes.cjs');
assert.equal(minutes("   "), 0);
assert.equal(minutes("one word"), 1);
assert.equal(minutes("hello   world\\n".repeat(100)),1);
assert.equal(minutes("x ".repeat(201)),2);
`,
);
const check = () =>
  execFileSync(process.execPath, ["--test"], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
assert.throws(check);
const before = readFileSync(tests);
const { p, home, close } = await openApp(true);
try {
  await p.getByText("New canvas", { exact: true }).waitFor();
  await p.getByRole("button", { name: "Run Codex" }).click();
  await p.getByLabel("Git working folder").fill(cwd);
  await p
    .getByLabel("Coding task")
    .fill(
      "Fix reading time in minutes.cjs. Empty text takes 0 minutes. Split words on whitespace, round up at 200 words per minute. Run node --test as a standalone command before and after the change. Preserve its output and exit status. Edit only minutes.cjs. Do not commit.",
    );
  await p.getByText("Start task", { exact: true }).click();
  await p.locator('[data-event="codex_started"]').waitFor({ timeout: 20000 });
  await p
    .locator('[data-event="codex_action"]')
    .first()
    .waitFor({ timeout: 150000 });
  await p.getByRole("button", { name: "Stop Codex" }).waitFor();
  console.log("Observed live activity before completion");
  await p
    .locator('[data-event="codex_file"]')
    .filter({ hasText: "minutes.cjs" })
    .first()
    .waitFor({ timeout: 150000 });
  await p.screenshot({ path: ".local/windows/codex-live.png" });
  await p.locator('[data-event="codex_finished"]').waitFor({ timeout: 150000 });
  console.log(await p.locator(".history ol").innerText());
  const actions = await p
    .locator('[data-event="codex_action"] b')
    .allTextContents();
  assert(actions.includes("Tests failed") && actions.includes("Tests passed"));
  assert.deepEqual(readFileSync(tests), before);
  console.log(check().trim());
  await p.screenshot({ path: ".local/windows/codex-result.png" });
} catch (error) {
  console.error((await p.locator("body").innerText()).slice(-1000));
  throw error;
} finally {
  await close();
}
const reopened = await openApp(true, home);
try {
  await reopened.p.getByRole("button", { name: "Agent activity" }).click();
  await reopened.p.locator('[data-event="codex_finished"]').waitFor();
  console.log("Reopened with persisted activity, no credentials required.");
} finally {
  await reopened.close();
}
