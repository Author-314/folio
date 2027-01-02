import { openApp } from "./windows-test-app.mjs";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import assert from "node:assert/strict";

const cwd = mkdtempSync(join(tmpdir(), "external-codex-"));
execFileSync("git", ["init", "-q"], { cwd });
writeFileSync(
  join(cwd, "total.cjs"),
  "module.exports = values => values.length;\n",
);
writeFileSync(
  join(cwd, "total.test.cjs"),
  "const sum = require('./total.cjs'); const assert = require('node:assert/strict'); assert.equal(sum([]),0); assert.equal(sum([3,5,-2]),6);\n",
);
const check = () =>
  execFileSync(process.execPath, ["--test"], { cwd, stdio: "pipe" });
assert.throws(check);
const { p, close } = await openApp(true);
try {
  await p.locator(".codex-feed > button").click();
  const events = p
    .locator("#external-events li")
    .filter({ hasText: basename(cwd) });
  const child = spawn(
    "codex.exe",
    [
      "exec",
      "--json",
      "--ignore-user-config",
      "--no-read-memories",
      "--no-subagents",
      "--web-search",
      "disabled",
      "--disable",
      "plugins",
      "--effort",
      "low",
      "--approve-for-me",
      "-",
    ],
    { cwd, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] },
  );
  const done = once(child, "close");
  child.stdin.end(
    "Fix total.cjs to sum a list of numbers, returning 0 for empty lists. Run node --test before and after the change as separate commands. Use apply_patch to edit only total.cjs. Do not commit.",
  );
  await events.first().waitFor({ timeout: 60000 });
  assert.equal(
    child.exitCode,
    null,
    "First update arrived after the task ended",
  );
  console.log("Visible before completion", await events.first().innerText());
  const [code] = await done;
  assert.equal(code, 0);
  await events
    .filter({ hasText: "Task finished" })
    .first()
    .waitFor({ timeout: 15000 });
  const text = (await events.allTextContents()).join("\n");
  console.log(text);
  assert(!text.includes("Fix total.cjs") && !text.includes("returning 0"));
  assert.match(text, /Tests passed/);
  assert.equal((text.match(/Task started/g) ?? []).length, 1);
  assert.match(text, /Tests failed/);
  check();
  await p.screenshot({ path: ".local/windows/external.png" });
  await p.getByText("Pause and clear", { exact: true }).click();
  await p.getByText("Resume tracking", { exact: true }).waitFor();
  assert.equal(await events.count(), 0);
  await p.getByText("Resume tracking", { exact: true }).click();
  await p.getByText("Listening", { exact: true }).waitFor();
} finally {
  await close();
}
