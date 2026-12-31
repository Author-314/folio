import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { once } from "node:events";
const home = mkdtempSync(join(tmpdir(), "Folio test ")),
  exe = join(home, "Folio.exe");
copyFileSync(".local/release/Folio.exe", exe);
const env = {
  ...process.env,
  LOCALAPPDATA: home,
  USERPROFILE: home,
  HOME: home,
  CODEX_HOME: join(home, ".codex"),
  PORT: "4598",
  FOLIO_DIR: join(home, "Folio", "data"),
};
const child = spawn(exe, ["--no-browser"], {
  env,
  cwd: home,
  windowsHide: true,
  stdio: ["ignore", "pipe", "inherit"],
});
const cli = new Client({ name: "smoke", version: "1" });
let browser;
try {
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("app exited");
    }),
  ]);
  browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH ??
      "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
  });
  const p = await browser.newPage();
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto("http://127.0.0.1:4598");
  await p
    .getByLabel("Reviewer key")
    .fill(readFileSync(join(env.FOLIO_DIR, "reviewer.key"), "utf8"));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByRole("button", { name: "Agent setup" }).click();
  const provider = p.locator("dialog select");
  await provider.selectOption("manual");
  const entry = JSON.parse(await p.locator("dialog pre").first().innerText())
    .mcpServers.folio;
  assert.equal(entry.command, exe);
  for (const name of ["codex", "claude", "gemini", "antigravity"]) {
    await provider.selectOption(name);
    const response = p.waitForResponse(
      (r) => r.url().endsWith("/api/agents") && r.request().method() === "POST",
    );
    await p
      .getByRole("dialog")
      .getByText("Connect agent", { exact: true })
      .click();
    const r = await response;
    const data = await r.json();
    assert(data.path?.startsWith(home) && data.changed, JSON.stringify(data));
    assert(existsSync(data.path));
    console.log(name, "registered");
  }
  const res = execFileSync("codex", ["mcp", "get", "folio"], {
    cwd: home,
    env,
    encoding: "utf8",
    windowsHide: true,
  });
  assert(res.includes("Folio.exe"));
  await cli.connect(new StdioClientTransport({ ...entry, env, cwd: home }));
  const call = async (args) =>
    cli.callTool({ name: "design", arguments: args });
  const example = JSON.parse(
    (await call({ op: "describe" })).content[0].text,
  ).example;
  assert(!(await call(example)).isError);
  assert(
    (
      await call({
        op: "approve",
        id: "d1",
        rev: 1,
        variant: "a",
        mode: "build",
      })
    ).isError,
  );
  await p.reload();
  await p
    .locator(".artboard")
    .getByText("Editorial", { exact: true })
    .first()
    .waitFor();
  console.log(
    "CLI configuration, stdio draft, reviewer separation and board refresh passed",
  );
} finally {
  await cli.close();
  await browser?.close();
  child.kill();
}
