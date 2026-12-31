import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, copyFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { once } from "node:events";
import { connect } from "./codex.ts";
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
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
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
  const btn = (name) => p.getByRole("button", { name, exact: true });
  async function approve() {
    const done = p.waitForResponse(
      (r) =>
        r.url().endsWith("/api/design") &&
        r.request().postDataJSON()?.op === "approve",
    );
    await btn("Approve for build").click();
    assert.equal((await done).status(), 200);
    await p.getByText("queued", { exact: true }).waitFor();
  }
  await approve();
  await btn("Projects").click();
  await p.getByPlaceholder("Project name").fill("Index");
  await p
    .getByPlaceholder("Pages, flows and creative direction")
    .fill("Build a connected exhibition guide");
  await btn("Create project").click();
  await btn("Add frame").waitFor();
  assert.equal(await p.locator("[data-tile]").count(), 0);
  const id = await p.getByLabel("Design", { exact: true }).inputValue();
  const codex = await connect(env.FOLIO_DIR, "http://127.0.0.1:4598");
  try {
    assert.match(
      (await codex.call({ op: "describe", focus: "pages" })).canvas,
      /screen.frame/,
    );
    const page = (name, route, frame, color, bg) => ({
      name,
      route,
      frame,
      root: "main",
      nodes: {
        main: {
          t: "stack",
          style: {
            padding: "42px",
            gap: "28px",
            color,
            "background-color": bg,
          },
          children: ["brand", "title"],
        },
        brand: {
          t: "text",
          text: "INDEX    /    EXHIBITIONS",
          style: { "letter-spacing": "3px", "font-size": "12px" },
        },
        title: {
          t: "text",
          text: name,
          style: {
            "font-size": "56px",
            "font-family": "Georgia",
            "line-height": "1",
          },
        },
      },
    });
    const home = page(
      "Forms in clay",
      "/",
      { x: -100, y: 0, w: 713, h: 528 },
      "#f2ebd6",
      "#323f33",
    );
    const next = page(
      "Visit the gallery",
      "/visit",
      { x: 759, y: 0, w: 417, h: 720 },
      "#28281e",
      "#efb789",
    );
    next.nodes.main.children.push("back");
    next.nodes.back = { t: "link", to: "@home", text: "Back to exhibition" };
    const screens = { home, visit: next };
    const other = page(
      "Stone & fire",
      "/",
      { x: 1322, y: 0, w: 530, h: 600 },
      "#262326",
      "#eee6db",
    );
    await codex.call({
      op: "patch",
      id,
      base: 1,
      set: {
        "/variants": {
          guide: {
            name: "Museum",
            start: "home",
            order: ["home", "visit"],
            screens,
          },
          second: {
            name: "Alternative",
            start: "archive",
            order: ["archive"],
            screens: { archive: other },
          },
        },
      },
    });
    const tile = p.locator('[data-tile="guide/home"]');
    await tile.waitFor();
    assert.equal(await p.locator("[data-tile]").count(), 3);
    await tile.click();
    await btn("Frame settings").click();
    await p.getByLabel("Height", { exact: true }).fill("610");
    await btn("Save frame").click();
    await tile.getByText("713 × 610").waitFor();
    const bounds = await tile.boundingBox();
    const saved = p.waitForResponse(
      (r) =>
        r.url().endsWith("/api/design") &&
        r.request().postDataJSON()?.op === "patch",
    );
    await p.mouse.move(bounds.x + 42, bounds.y + 53);
    await p.mouse.down();
    await p.mouse.move(bounds.x + 42, bounds.y + 83, { steps: 5 });
    await p.mouse.up();
    assert.equal((await saved).status(), 200);
    await btn("Connect").click();
    await p.getByLabel("Link text").fill("Plan your visit");
    await btn("Add link").click();
    await tile.getByText("Plan your visit").waitFor();
    await p.reload();
    await tile.waitFor();
    assert.equal(await p.locator(".canvas-lines path").count(), 2);
    await btn("Zoom in").click();
    await btn("Fit canvas").click();
    await p.screenshot({ path: ".local/release/canvas.png" });
    await p.setViewportSize({ width: 390, height: 844 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: ".local/release/canvas-mobile.png" });
    await p.setViewportSize({ width: 1280, height: 800 });
    await btn("New design").click();
    await p.getByLabel("Design name").fill("Editorial");
    await p.getByLabel("Frame name").fill("Archive");
    await btn("Save frame").click();
    await btn("Editorial / Archive").waitFor();
    assert.equal(await p.locator("[data-tile]").count(), 4);
    await tile.click();
    await btn("Play").click();
    const board = p.locator(".artboard");
    await board.getByText("Plan your visit").click();
    await board.getByText("Visit the gallery").first().waitFor();
    assert.equal(
      await board.locator("main").evaluate((el) => el.style.width),
      "417px",
    );
    await board.getByText("Back to exhibition").click();
    await board.getByText("Forms in clay").waitFor();
    assert.equal(
      await board.locator("main").evaluate((el) => el.style.height),
      "610px",
    );
    await btn("Canvas").click();
    await btn("Edit").click();
    await approve();
    const queue = await codex.call({ op: "tasks" });
    assert.deepEqual(
      queue.batch.items.map((i) => i.brief),
      ["Make room for ideas", "Build a connected exhibition guide"],
    );
    assert.deepEqual(
      JSON.parse((await call({ op: "tasks" })).content[0].text),
      queue,
    );
    for (const { task, id, variant, rev } of queue.tasks) {
      const claim = { task, id, variant, rev };
      const h = await codex.call({ op: "handoff", ...claim });
      if (variant === "guide") {
        assert(h.variants.guide.screens.home.frame.y > 0);
        assert.equal(h.variants.guide.screens.home.frame.h, 610);
        assert(!h.variants.second);
      }
      await codex.call({
        op: "report_failure",
        ...claim,
        reason: "check_failed",
        detail: "Smoke test only. No checkout.",
      });
    }
    assert.deepEqual(errors, []);
    console.log(
      "Blank board, custom frames, connections, Play, layout persistence, automatic batches over CLI HTTP and stdio passed",
    );
  } finally {
    codex.close();
  }
} finally {
  await cli.close();
  await browser?.close();
  child.kill();
}
