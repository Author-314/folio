import { chromium } from "playwright";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { once } from "node:events";
import { Service } from "../src/server/service.ts";
import { serve } from "../src/server/http.ts";
import { connect } from "./codex.ts";
import { execFileSync } from "node:child_process";
import { setup, git, commit } from "./setup.ts";
import { checkout, initial, sync } from "./fixture-writer.ts";
mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(".local/run-"),
  evidence = resolve(dir, "evidence");
mkdirSync(evidence);
const port = 4382,
  origin = "http://127.0.0.1:" + port;
const { target, patch } = await setup(dir, false);
console.log("Evidence:", evidence);
let db = new Service(dir),
  server = serve(db, port);
const brave =
  process.env.BROWSER_PATH ??
  "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
let agent: Awaited<ReturnType<typeof connect>> | undefined;
const browser = await chromium.launch({
  executablePath: existsSync(brave) ? brave : undefined,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
let polls = 0,
  reads = 0;
page.on("request", (r) => {
  if (r.url().includes("/api/session")) polls++;
  if (r.url().endsWith("/api/design") && r.postDataJSON()?.op === "read")
    reads++;
});
page.setDefaultTimeout(6000);
page.on("pageerror", (e) => console.error(e.message));
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const input = page.getByLabel("Text", { exact: true });
const shot = (name: string) =>
  page.screenshot({ path: join(evidence, name + ".png"), fullPage: true });
const call = (o: any) => agent!.call(o);
const read = () => call({ op: "read", id: "alpine", full: true });
const inspect = () =>
  db.call(
    { actor: "reviewer1", role: "maintainer", repo: "demo" },
    { op: "read", id: "alpine", full: true },
  );
async function approve(label: string) {
  const previous = inspect().task?.task;
  await button(label).click();
  await page.getByText("queued", { exact: true }).waitFor();
  assert.notEqual(inspect().task.task, previous);
}
async function stop() {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.db.close();
}
async function verify(ref: string, text: string, name: string) {
  assert.equal(git(target, "rev-parse", "HEAD"), ref);
  assert.equal(git(target, "status", "--porcelain"), "");
  const app = (
    await import(pathToFileURL(checkout(target, "server.mjs")).href)
  ).start(0);
  await once(app, "listening");
  const view = await browser.newPage();
  try {
    for (const width of [1440, 390]) {
      await view.setViewportSize({ width, height: 900 });
      await view.goto("http://127.0.0.1:" + app.address().port);
      assert(
        await view
          .locator("img")
          .evaluate((i: HTMLImageElement) => i.naturalWidth > 0),
      );
      assert(
        await view.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      const link = view.getByRole("link", { name: text, exact: true });
      assert.equal(await link.getAttribute("href"), "/signup");
      await view.screenshot({
        path: join(evidence, name + "-" + width + ".png"),
        fullPage: true,
      });
      await link.click();
      await view.getByRole("heading", { name: "Join Alpine" }).waitFor();
      await view.getByLabel("Email").fill("demo@example.com");
      await view.getByRole("button", { name: "Join" }).click();
      await view.getByText("Welcome to Alpine!").waitFor();
    }
  } finally {
    await view.close();
    app.close();
  }
  return [
    "clean Git HEAD",
    "desktop 1440",
    "mobile 390",
    "CTA copy and /signup",
    "join form",
  ];
}
try {
  agent = await connect(dir, origin);
  assert.equal((await call(patch)).rev, 1);
  await assert.rejects(
    call({ op: "approve", id: "alpine", variant: "a", mode: "build", rev: 1 }),
    /FORBIDDEN/,
  );
  agent.close();
  agent = undefined;
  await page.goto(origin);
  await page
    .getByLabel("Reviewer key")
    .fill(readFileSync(join(dir, "reviewer.key"), "utf8"));
  await button("Sign in").click();
  await button("Panorama").waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".artboard .frame")
        ?.shadowRoot?.querySelector("img")?.naturalWidth,
  );
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(10, 10);
  await shot("board");
  await page.locator('.artboard [data-node="title"]').focus();
  await page.keyboard.press("Enter");
  assert.equal(await input.inputValue(), "Take the long way.");
  await button("Move down").click();
  await button("Move up").click();
  await page.locator('.artboard [data-node="landscape"]').click();
  await page.locator("input[type=file]").setInputFiles({
    name: "tiny.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
      "base64",
    ),
  });
  await page.waitForFunction(
    () =>
      document
        .querySelector(".artboard .frame")
        ?.shadowRoot?.querySelector("img")?.naturalWidth === 1,
  );
  await page.getByTitle("Reset edits").click();
  await button("Saved").waitFor();
  await page.locator('.artboard [data-node="cta"]').click();
  await button("Mobile").click();
  await shot("mobile-preview");
  await button("Split view").click();
  await input.fill("Become a member");
  await button("Desktop").click();
  await shot("split");
  await button("Panorama").click();
  await input.fill("Join our club");
  await approve("Approve for build");
  await button("Split view").click();
  await input.fill("Become a member today");
  await button("Save draft").click();
  await button("Saved").waitFor();
  await button("Panorama").click();
  assert.equal(inspect().design.rev, 3);
  await stop();
  db = new Service(dir);
  server = serve(db, port);
  agent = await connect(dir, origin);
  async function claim() {
    const { tasks } = await call({ op: "tasks" });
    assert.equal(tasks.length, 1);
    const { id, variant, rev, task } = tasks[0];
    const pin = { id, variant, rev, task };
    return { pin, h: await call({ op: "handoff", ...pin }) };
  }
  const first = await claim();
  assert.equal(first.h.rev, 2);
  assert.equal(first.h.variants.a.screens.home.nodes.cta.text, "Join our club");
  assert.deepEqual(Object.keys(first.h.variants), ["a"]);
  await call({ op: "handoff", ...first.pin });
  const { map, ref } = await initial(dir, target, origin, first.h);
  const activity = button("Agent activity");
  await activity.focus();
  await page.keyboard.press("Enter");
  const rows = page.locator(".history li");
  const progress = (event: object) =>
    call({ op: "progress", ...first.pin, event });
  const start = Date.now();
  await progress({ kind: "changed", file: "index.html" });
  await rows.filter({ hasText: "Changed index.html" }).waitFor();
  const latency = Date.now() - start;
  assert(latency < 2000);
  assert.equal(inspect().task.status, "claimed");
  const priorRows = await rows.allTextContents();
  await page.reload();
  await activity.click();
  await rows.filter({ hasText: "Changed index.html" }).waitFor();
  assert.deepEqual(await rows.allTextContents(), priorRows);
  const idleReads = reads,
    startPolls = polls;
  await page.context().setOffline(true);
  await page.getByText(/Connection lost/).waitFor();
  await progress({ kind: "testing", check: "browser" });
  await page.context().setOffline(false);
  await rows.filter({ hasText: "Running browser checks" }).waitFor();
  await page.getByText(/Connection lost/).waitFor({ state: "hidden" });
  assert.equal(await rows.filter({ hasText: "Changed index.html" }).count(), 1);
  assert.equal(reads, idleReads);
  console.log(
    "Activity visible in",
    latency,
    "ms. Refresh and reconnect passed.",
    polls - startPolls,
    "polls without a full design read.",
  );
  await shot("activity");
  await activity.click();
  await page.locator('.artboard [data-node="cta"]').click();
  const checks = await verify(ref, "Join our club", "build");
  await progress({ kind: "passed", check: "browser" });
  assert.equal(inspect().design.builds.a, undefined);
  await call({ op: "handoff", ...first.pin });
  await call({
    op: "record_build",
    ...first.pin,
    map,
    ref,
    checks,
    key: "initial",
  });
  console.log("Build verified", ref);
  await button("Apply updates").waitFor();
  await button("Split view").click();
  await input.fill("Join a walk");
  await button("Panorama").click();
  await input.fill("Start exploring");
  await approve("Apply updates");
  const second = await claim();
  const changes = async ({ pin, h }: typeof first) =>
    call({
      op: "changes",
      task: pin.task,
      id: pin.id,
      variant: "a",
      from: h.prior.rev,
      to: pin.rev,
    });
  const { edits } = await changes(second);
  assert.deepEqual(edits, [
    {
      path: "/variants/a/screens/home/nodes/cta/text",
      old: "Join our club",
      new: "Start exploring",
      actors: ["reviewer1"],
      source: map["home/cta"],
    },
  ]);
  await call({ op: "handoff", ...second.pin });
  const next = sync(target, second.h, edits[0]);
  assert(next);
  assert.equal(git(target, "diff", "--numstat", ref, next), "1\t1\tindex.html");
  const syncChecks = await verify(next, "Start exploring", "sync");
  await call({ op: "handoff", ...second.pin });
  await call({
    op: "record_build",
    ...second.pin,
    ref: next,
    checks: syncChecks,
  });
  assert.equal((await read()).design.builds.a.ref, next);
  console.log("One-line sync verified", next);
  await page.getByText("completed", { exact: true }).waitFor();
  await shot("receipt");
  await button("Feedback").click();
  await button("Run sample").click();
  await button("Approve proposal v1").waitFor();
  assert.equal(await button("Copy approved brief").count(), 0);
  await button("Approve proposal v1").click();
  await page.evaluate(() => {
    let copy = "";
    navigator.clipboard.writeText = async (v) => {
      copy = v;
    };
    navigator.clipboard.readText = async () => copy;
  });
  await button("Copy approved brief").click();
  await page.getByText("Approved brief copied.").waitFor();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(brief, /node verify-cta.mjs/);
  const check = "verify-cta.mjs";
  assert.equal(git(target, "status", "--porcelain"), "");
  writeFileSync(
    join(target, check),
    `import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync(new URL('index.html',import.meta.url),'utf8')
assert.equal(source.match(/id="HeroCTA"/g)?.length,1)
assert.ok(source.includes('<a id="HeroCTA" href="/signup">Start exploring</a>'))
`,
    { flag: "wx" },
  );
  const feedbackCommit = commit(
    target,
    "Add approved CTA regression check",
    check,
  );
  execFileSync(process.execPath, [check], { cwd: target, windowsHide: true });
  await page.getByPlaceholder("Commit SHA or PR URL").fill(feedbackCommit);
  await page
    .getByPlaceholder("Verification evidence")
    .fill("node verify-cta.mjs passed on clean HEAD");
  await button("Link change").click();
  await page.getByText(/Verified · /).waitFor();
  await shot("proposal");
  await button("Close").click();
  console.log("Approved feedback check verified", feedbackCommit);
  await input.fill("Walk with us");
  await approve("Apply updates");
  const third = await claim(),
    change = (await changes(third)).edits[0];
  const html = checkout(target, "index.html");
  const overlap = readFileSync(html, "utf8").replace(
    "Start exploring",
    "Local edit",
  );
  writeFileSync(html, overlap);
  assert.equal(sync(target, third.h, change), null);
  await call({
    op: "report_failure",
    ...third.pin,
    reason: "conflict",
    detail: "Local edit overlaps HeroCTA in index.html.",
  });
  assert.equal(readFileSync(html, "utf8"), overlap);
  assert.equal((await read()).design.builds.a.ref, next);
  await page.getByText("blocked", { exact: true }).waitFor();
  await activity.click();
  await rows.filter({ hasText: "Agent reported a blocker" }).waitFor();
  await shot("blocked");
  writeFileSync(
    join(evidence, "result.json"),
    JSON.stringify(
      {
        client: "codex app-server",
        latency,
        ref,
        next,
        brief,
        feedbackCommit,
        checks,
        syncChecks,
        edits,
        blocked: inspect().task,
      },
      null,
      2,
    ),
  );
  console.log("Conflict preserved, receipt unchanged");
  await input.fill("Preserve this local draft");
  await call({
    op: "patch",
    id: "alpine",
    base: 5,
    set: { "/variants/b/name": "Concurrent change" },
  });
  await button("Reapply edits").waitFor();
  assert(await button("Save draft").isDisabled());
  assert.equal(await input.inputValue(), "Preserve this local draft");
  assert.equal(inspect().task.status, "blocked");
  const newPin = db.call(
    { actor: "reviewer1", role: "maintainer", repo: "demo" },
    { op: "approve", id: "alpine", variant: "a", mode: "sync", rev: 6 },
  );
  await call({
    op: "handoff",
    id: "alpine",
    variant: "a",
    rev: 6,
    task: newPin.task,
  });
  await rows.filter({ hasText: "Agent claimed task · r6" }).waitFor();
  assert.equal(await input.inputValue(), "Preserve this local draft");
  await call({
    op: "report_failure",
    id: "alpine",
    variant: "a",
    rev: 6,
    task: newPin.task,
    reason: "conflict",
    detail: "Overlap remains.",
  });
  await page.getByText("blocked", { exact: true }).waitFor();
  await button("Discard edits").click();
  await button("Saved").waitFor();
  await call({
    op: "patch",
    id: "alpine",
    base: 6,
    set: { "/variants/a/screens/home/nodes/cta/text": "Live preview" },
  });
  await page
    .locator(".artboard")
    .getByText("Live preview", { exact: true })
    .waitFor();
  assert.equal(await input.inputValue(), "Live preview");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Mobile").click();
  await page.waitForFunction(() => {
    const main = document
      .querySelector(".artboard .frame")
      ?.shadowRoot?.querySelector("main");
    return main && main.getBoundingClientRect().width > 335;
  });
  await shot("narrow-board");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await button("Sign out").click();
  await page.getByLabel("Reviewer key").waitFor();
  const stopped = polls;
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(polls, stopped);
  assert.equal((await page.request.get(origin + "/api/session")).status(), 401);
} catch (e) {
  await shot("failure");
  throw e;
} finally {
  agent?.close();
  await browser.close();
  await stop();
}
