import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { randomInt } from "node:crypto";

export async function openApp(
  real,
  home = mkdtempSync(join(tmpdir(), "Whichrev test ")),
) {
  const exe = join(home, "Whichrev.exe"),
    port = randomInt(40000, 59000);
  if (!existsSync(exe))
    copyFileSync(".local/release/Whichrev/Whichrev.exe", exe);
  const env = {
    ...process.env,
    LOCALAPPDATA: home,
    ...(real ? {} : { CODEX_HOME: join(home, ".codex") }),
    FOLIO_DIR: join(home, "Whichrev", "data"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port,
  };
  const child = spawn(exe, [], { env, cwd: home, stdio: "ignore" });
  let browser, p;
  const close = async () => {
    if (child.exitCode === null) {
      execFileSync(
        "pwsh.exe",
        [
          "-NoProfile",
          "-Command",
          "(Get-Process -Id " + child.pid + ").CloseMainWindow()",
        ],
        { windowsHide: true },
      );
      for (let i = 0; i < 70 && child.exitCode === null; i++) await delay(100);
      if (child.exitCode === null) child.kill();
    }
    await browser?.close();
    assert.equal(child.exitCode, 0, "Window did not close cleanly");
  };
  try {
    const url = "http://127.0.0.1:" + port;
    for (let i = 0; i < 220; i++) {
      assert(child.exitCode === null, "App exited early");
      if (await fetch(url + "/json/version").catch(() => false)) break;
      await delay(250);
    }
    browser = await chromium.connectOverCDP(url);
    for (let i = 0; i < 150 && !p; i++) {
      p = browser
        .contexts()[0]
        ?.pages()
        .find((page) => page.url().startsWith("https://whichrev.local/"));
      if (!p) await delay(200);
    }
    assert(p, "Missing Whichrev window");
    p.setDefaultTimeout(8500);
    p.on("pageerror", (e) => console.error(e.message));
    p.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text().slice(0, 180));
    });
    p.on("response", async (r) => {
      if (r.status() >= 400)
        console.error(
          r.url(),
          r.status(),
          (await r.text().catch(() => "")).slice(0, 150),
        );
    });
    await p.getByRole("button", { name: "Run Codex" }).waitFor();
    assert.equal(await p.getByLabel("Reviewer key").count(), 0);
    assert(!existsSync(join(env.FOLIO_DIR, "reviewer.key")));
    return { p, home, env, close };
  } catch (e) {
    if (p) console.error((await p.locator("body").innerText()).slice(0, 220));
    console.error(home);
    child.kill();
    await browser?.close();
    throw e;
  }
}
