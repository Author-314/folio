import { chromium, type Page, type Locator } from "playwright";
import { build, preview } from "vite";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import { Service } from "../src/server/service";
import { serve } from "../src/server/http";
import { setup, git } from "./setup";
import { connect } from "./codex";
import { implement, updateSite } from "./showroom-writer";

mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(".local/onda-"),
  out = resolve(dir, "evidence");
mkdirSync(out);
console.log("Run", dir);
const { target, demo } = await setup(dir, false);
const db = new Service(dir),
  server = serve(db, 4384),
  origin = "http://127.0.0.1:4384";
const brave =
  process.env.BROWSER_PATH ??
  "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const browser = await chromium.launch({
  executablePath: existsSync(brave) ? brave : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const errors: string[] = [];
const report: Record<string, unknown> = {};
function observe(p: Page) {
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
}
const p = await browser.newPage({
  viewport: { width: 1440, height: 1080 },
  hasTouch: true,
});
observe(p);
const btn = (name: string) => p.getByRole("button", { name, exact: true });
const board = p.locator(".artboard");
const shot = async (page: Page, name: string) => {
  await page.screenshot({ path: join(out, name + ".png"), fullPage: true });
};
const engine = async (scope: Locator) => {
  await scope
    .locator('[data-renderer="WebGL"],[data-renderer="WebGPU"]')
    .waitFor();
  return scope.locator("[data-renderer]").getAttribute("data-renderer");
};
async function exercise(scope: Locator, via: "click" | "tap" | "keyboard") {
  const writes: string[] = [];
  const record = (request: import("playwright").Request) => {
    if (
      request.url() === origin + "/api/design" &&
      request.postDataJSON()?.op === "read"
    )
      return;
    if (request.method() !== "GET" || new URL(request.url()).search)
      writes.push(request.method() + " " + new URL(request.url()).pathname);
  };
  scope.page().on("request", record);
  const fire = async (l: Locator) => {
    if (via === "keyboard") {
      await l.focus();
      await l.press("Enter");
    } else await l[via]();
  };
  await fire(scope.getByText("View collection", { exact: true }));
  await fire(
    scope.getByRole("button", { name: "Inspect the shade", exact: true }),
  );
  await fire(scope.getByText("Ask about Sola", { exact: true }));
  const form = scope.locator("form");
  await fire(form.getByRole("button"));
  assert(await form.isVisible());
  await form.getByLabel("Email address").fill("demo@example.com");
  await form
    .getByLabel("What would you like to know?")
    .fill("How bright is Sola?");
  await fire(form.getByRole("button"));
  await scope.getByText("Thank you.", { exact: true }).waitFor();
  scope.page().off("request", record);
  assert.deepEqual(writes, []);
  if (scope === board) assert.equal(scope.page().url(), origin + "/");
}
let cli: Awaited<ReturnType<typeof connect>> | undefined;
const call = (op: unknown) => cli!.call(op);
async function claim() {
  const { tasks } = await call({ op: "tasks", id: "onda" });
  assert.equal(tasks.length, 1);
  const { id, variant, rev, task } = tasks[0],
    pin = { id, variant, rev, task };
  const h = await call({ op: "handoff", ...pin });
  assert.equal(h.folder, "showroom");
  assert.deepEqual(Object.keys(h.variants), ["day"]);
  return { h, pin };
}
async function verify(name: string, ref: string) {
  const root = join(target, "showroom");
  assert.equal(git(target, "rev-parse", "HEAD"), ref);
  assert.equal(git(target, "status", "--porcelain"), "");
  await build({ root, configFile: false, logLevel: "error" });
  const app = await preview({
    root,
    configFile: false,
    preview: { host: "127.0.0.1", port: 4385, strictPort: true },
    logLevel: "error",
  });
  try {
    const url = "http://127.0.0.1:4385";
    for (const width of [1440, 390]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 960 },
        hasTouch: width === 390,
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      observe(page);
      for (const [path, text] of [
        ["/confirmation", "Thank you."],
        ["/inquiry", "Tell us about your space."],
        ["/products/sola", "A softer glow."],
        ["/gallery", "Sola in persimmon."],
        ["/", "Light, shaped by hand."],
      ]) {
        await page.goto(url + path);
        await page.getByText(text, { exact: true }).waitFor();
        assert(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        );
      }
      report[name + width] = await engine(page.locator("#root"));
      await page.waitForFunction(
        () => !document.getAnimations().some((a) => a.playState === "running"),
      );
      await shot(page, name + "-" + width);
      await exercise(page.locator("#root"), width === 390 ? "tap" : "keyboard");
      assert.equal(new URL(page.url()).pathname, "/confirmation");
      await page.close();
    }
  } finally {
    await app.close();
  }
  return [
    "Vite production build",
    "5 direct routes × 2 widths",
    "1440 keyboard",
    "390 touch reduced motion",
    "inquiry validation and confirmation",
  ];
}
try {
  cli = await connect(dir, origin);
  assert.equal((await call(demo)).rev, 1);
  const read = () => call({ op: "read", id: "onda", full: true });
  await p.goto(origin);
  await p
    .getByLabel("Reviewer key")
    .fill(readFileSync(join(dir, "reviewer.key"), "utf8"));
  await btn("Sign in").click();
  report.adapter = await p.evaluate(async () => {
    const a = await navigator.gpu?.requestAdapter();
    if (!a) return "none";
    const info = a.info;
    return {
      vendor: info.vendor,
      architecture: info.architecture,
      fallback: info.isFallbackAdapter,
    };
  });
  await btn("Projects").click();
  await p
    .getByRole("dialog")
    .getByRole("button", { name: /Onda Lighting/ })
    .click();
  await btn("Atelier").click();
  await btn("From start").click();
  await exercise(board, "keyboard");
  await btn("Edit").click();
  await btn("Daylight").click();
  await board.getByText("Light, shaped by hand.").waitFor();
  report.preferred = await engine(board);
  await shot(p, "preferred");
  console.log("Preferred", report.preferred);
  await btn("Pages & flow").click();
  await p.locator('input[name="name"]').fill("Welcome");
  await btn("Save page").click();
  await btn("Welcome").waitFor();
  await btn("Gallery").click();
  await board.locator(".spot").click();
  await btn("Redraw area").click();
  const image = board.locator('[data-node="media"]');
  await image.scrollIntoViewIfNeeded();
  const b = await image.boundingBox();
  assert(b);
  await p.mouse.move(b.x + 0.22 * b.width, b.y + 0.13 * b.height);
  await p.mouse.down();
  await p.mouse.move(b.x + 0.8 * b.width, b.y + 0.46 * b.height, { steps: 6 });
  await p.mouse.up();
  await p.getByLabel("Touch destination").selectOption("@inquiry");
  await btn("Save draft").click();
  await btn("Saved").waitFor();
  const saved = (await read()).design.variants.day.screens.gallery.nodes.media
    .hotspots.shade;
  assert.equal(saved.to, "@inquiry");
  assert(Math.abs(saved.box.x - 22) <= 1);
  report.drawn = saved.box;
  await p.getByLabel("Touch destination").selectOption("@detail");
  await btn("Welcome").click();
  await board
    .locator('[data-node="media"]')
    .click({ position: { x: 5, y: 5 } });
  await p.getByLabel("Renderer").selectOption("poster");
  await board.locator('[data-renderer="Poster"]').waitFor();
  await shot(p, "poster");
  report.poster = await board
    .locator("[data-renderer]")
    .getAttribute("data-renderer");
  await btn("Play").click();
  await board.getByRole("button", { name: /Explore Sola/ }).click();
  await board.getByText("A softer glow.").waitFor();
  await btn("Restart").click();
  await btn("Edit").click();
  await board
    .locator('[data-node="media"]')
    .click({ position: { x: 5, y: 5 } });
  await p.getByLabel("Renderer").selectOption("webgl");
  await p.getByLabel("Roughness").fill("0.47");
  report.forced = await engine(board);
  assert.equal(report.forced, "WebGL");
  await p.mouse.move(15, 15);
  await shot(p, "editor");
  for (const via of ["click", "tap", "keyboard"] as const) {
    await btn(via === "tap" ? "Mobile" : "Desktop").click();
    await p.emulateMedia({
      reducedMotion: via === "tap" ? "reduce" : "no-preference",
    });
    await btn("From start").click();
    await engine(board);
    if (via === "tap")
      assert.equal(
        await board
          .locator("main")
          .evaluate((el) => el.getAnimations({ subtree: true }).length),
        0,
      );
    else if (via === "click") {
      const canvas = board.locator("canvas");
      await canvas.focus();
      await canvas.press("ArrowRight");
      const rect = await canvas.boundingBox();
      assert(rect);
      await p.mouse.move(rect.x + 28, rect.y + 40);
      await p.mouse.down();
      await p.mouse.move(rect.x + 102, rect.y + 45);
      await p.mouse.up();
    }
    await exercise(board, via);
    await btn("Back").click();
    await board.locator("form").waitFor();
    await btn("Forward").click();
    await board.getByText("Thank you.").waitFor();
    await btn("Restart").click();
    await board.getByText("Light, shaped by hand.").waitFor();
    await btn("Edit").click();
    console.log(via, "passed");
  }
  await p.getByLabel("Build folder").selectOption("showroom");
  await btn("Approve for build").click();
  await p.getByText("queued", { exact: true }).waitFor();
  const first = await claim();
  assert.equal(first.h.scenes.sola.objects.shade.roughness, 0.47);
  assert.equal(first.h.variants.day.screens.home.name, "Welcome");
  const { ref, map } = await implement(dir, target, origin, first.h);
  const checks = await verify("initial", ref);
  await call({ op: "handoff", ...first.pin });
  const preview = "http://127.0.0.1:4321/";
  await call({ op: "record_build", ...first.pin, checks, map, ref, preview });
  console.log("Build", ref);
  await btn("Apply updates").waitFor();
  await p.getByText(/Page transition ·/).click();
  await p.getByLabel("Duration (ms)").last().fill("720");
  await p.getByLabel("Scrub timeline").last().fill("50");
  await p.waitForFunction(() =>
    document
      .querySelector(".artboard .frame")
      ?.shadowRoot?.querySelector("main")
      ?.getAnimations()
      .some((a) => a.currentTime === 360),
  );
  await btn("Reset preview").click();
  await btn("Apply updates").click();
  await p.getByText("queued", { exact: true }).waitFor();
  const second = await claim();
  const { edits } = await call({
    op: "changes",
    id: "onda",
    variant: "day",
    task: second.pin.task,
    from: first.pin.rev,
    to: second.pin.rev,
  });
  assert.equal(edits.length, 1);
  assert.equal(edits[0].path, "/timelines/fade/duration");
  await call({ op: "handoff", ...second.pin });
  const next = updateSite(target, second.h, edits[0]);
  assert.equal(
    git(target, "diff", "--numstat", ref, next),
    "1\t1\tshowroom/design.json",
  );
  const syncChecks = await verify("sync", next);
  await call({ op: "handoff", ...second.pin });
  await call({
    op: "record_build",
    ...second.pin,
    ref: next,
    checks: syncChecks,
    preview,
  });
  assert.equal(db.one("SELECT COUNT(*) n FROM build_receipts")!.n, 2);
  await p.getByText("completed", { exact: true }).waitFor();
  await shot(p, "receipt");
  await btn("Projects").click();
  await p.getByPlaceholder("Project name").fill("New studio");
  await btn("Create project").click();
  await btn("Add frame").click();
  await p.getByLabel("Frame name").fill("Home");
  await p.getByLabel("Width", { exact: true }).fill("920");
  await p.getByLabel("Height", { exact: true }).fill("760");
  await btn("Save frame").click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await p.locator(".board").count(), 1);
  await btn("Edit").click();
  await btn("Pages & flow").click();
  await p.getByPlaceholder("New page").fill("About");
  await p.getByPlaceholder("/route").fill("/about");
  await btn("Add").click();
  await btn("About").waitFor();
  await btn("Pages & flow").click();
  await btn("Duplicate").click();
  await btn("About copy").waitFor();
  await btn("Pages & flow").click();
  await btn(
    "Up " +
      (
        await call({
          op: "read",
          id: await p.getByLabel("Design", { exact: true }).inputValue(),
          full: true,
        })
      ).design.variants.a.order[2],
  ).click();
  await btn("Pages & flow").click();
  p.once("dialog", (d) => d.accept());
  await btn("Remove").click();
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(await btn("About copy").count(), 0);
  assert.deepEqual(errors, []);
  report.passed = [
    "Atelier keyboard and Daylight mouse, touch, keyboard",
    "Mock inquiry without network writes",
    "Back, forward and restart inside Play",
    "Reduced motion, orbit controls and poster navigation",
    "Rename page, redraw and retarget hotspot, edit material",
    "Scrub 720 ms transition to 360 ms",
    "Project creation, page add, duplicate, reorder and removal",
    "Two immutable receipts and a one-line sync",
  ];
  writeFileSync(
    join(out, "result.json"),
    JSON.stringify(
      {
        ref,
        next,
        checks,
        edits,
        report,
        initialRevision: first.pin.rev,
        syncedRevision: second.pin.rev,
      },
      null,
      2,
    ),
  );
  console.log("Synced", next, report);
} catch (e) {
  await shot(p, "failure");
  throw e;
} finally {
  cli?.close();
  await browser.close();
  server.closeAllConnections();
  server.close();
  db.db.close();
}
