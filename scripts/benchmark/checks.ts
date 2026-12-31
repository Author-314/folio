import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import type { Browser, Locator, Page } from "playwright";
import type { Run } from "./runner";
import { briefs } from "./briefs";

async function shot(p: Page, dir: string, row: Run, name: string) {
  const file = (row.edit ? "edit" : "build") + "-" + name + ".png";
  const image = await p.screenshot({
    path: join(dir, file),
    fullPage: true,
    timeout: 5000,
  });
  row.artifacts.push(file);
  row.events.push({
    stage: "browser verification",
    op: "screenshot",
    context: false,
    bytes: image.length,
  });
}
async function flow(scope: Locator, row: Run, touch: boolean) {
  const b = briefs[row.id],
    title = row.edit ? b.next : b.title;
  const fire = async (l: Locator) => {
    if (touch) await l.tap();
    else await l.press("Enter");
  };
  await scope.getByText(title, { exact: true }).waitFor();
  if (row.id === "site")
    await fire(scope.getByRole("link", { name: "Open journal", exact: true }));
  else {
    const button = (name: string) =>
      scope.getByRole("button", { name, exact: true });
    for (const name of ["Morning", "Evening"]) {
      await fire(button(name));
      assert.equal(
        await button(name).getAttribute("aria-pressed"),
        "true",
        "Selected choice must be pressed",
      );
      assert.equal(await scope.locator('[aria-pressed="true"]').count(), 1);
      await scope.getByText(name, { exact: true }).nth(1).waitFor();
    }
    const input = scope.getByLabel("Email", { exact: true });
    assert(
      await input.evaluate(
        (e: HTMLInputElement) => e.required && e.type === "email",
      ),
      "Required email field",
    );
    await input.fill("invalid");
    await fire(button("Reserve"));
    assert(await input.isVisible(), "Invalid email must stay on form");
    await input.fill("guest@example.com");
    await fire(button("Reserve"));
  }
  await scope.getByText(b.detail, { exact: true }).waitFor();
}
export async function approve(
  browser: Browser,
  dir: string,
  origin: string,
  row: Run,
  rev: number,
) {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    hasTouch: true,
  });
  p.setDefaultTimeout(4500);
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  try {
    await p.goto(origin);
    await p
      .getByLabel("Reviewer key")
      .fill(readFileSync(join(dir, "state/reviewer.key"), "utf8"));
    await btn("Sign in").click();
    for (const mobile of [false, true]) {
      await btn(mobile ? "Mobile" : "Desktop").click();
      await btn("From start").click();
      await flow(p.locator(".artboard"), row, mobile);
      await btn("Edit").click();
    }
    if (!row.edit) await p.getByLabel("Build folder").selectOption("showroom");
    const approved = p.waitForResponse(
      (r) =>
        r.url() === origin + "/api/design" &&
        r.request().postDataJSON()?.op === "approve",
    );
    await btn(row.edit ? "Apply updates" : "Approve for build").click();
    assert.equal((await (await approved).json()).rev, rev);
    await p.getByText("queued", { exact: true }).waitFor();
    row.actions++;
    await shot(p, dir, row, "approval");
  } catch (e) {
    await shot(p, dir, row, "preview-error").catch(() => {});
    throw e;
  } finally {
    await p.close();
  }
}

async function visual(page: Page, title: string) {
  const heading = page.getByText(title, { exact: true });
  await heading.waitFor();
  const style = await heading.evaluate((el) => {
    const s = getComputedStyle(el);
    let bg = false;
    for (let n: Element | null = el; n; n = n.parentElement) {
      if (getComputedStyle(n).backgroundColor === "rgb(255, 248, 237)")
        bg = true;
    }
    return {
      ink: s.color === "rgb(22, 47, 52)",
      cream: bg,
      large: parseFloat(s.fontSize) >= 32,
      fits:
        el.getBoundingClientRect().right <= innerWidth + 1 &&
        el.getBoundingClientRect().left >= 0 &&
        document.documentElement.scrollWidth <= innerWidth,
    };
  });
  for (const [k, ok] of Object.entries(style))
    assert(ok, "Title check " + k + " failed for " + title);
}
export async function verify(
  browser: Browser,
  dir: string,
  app: string,
  row: Run,
  url: string,
) {
  const origin = new URL(url).origin,
    b = briefs[row.id],
    title = row.edit ? b.next : b.title;
  const server = express()
    .use((req, res, next) => {
      res.set(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
      );
      next();
    })
    .use(express.static(app))
    .get(/.*/, (_, res) => res.sendFile("index.html", { root: app }))
    .listen(Number(new URL(url).port), "127.0.0.1");
  await once(server, "listening");
  try {
    for (const width of [1440, 390]) {
      const touch = width === 390;
      const p = await browser.newPage({
        viewport: { width, height: touch ? 844 : 960 },
        hasTouch: touch,
        reducedMotion: touch ? "reduce" : "no-preference",
        serviceWorkers: "block",
      });
      p.setDefaultTimeout(3800);
      const rejected: string[] = [];
      p.on("pageerror", (error) =>
        rejected.push("browser exception " + error.name),
      );
      p.on("console", (msg) => {
        if (
          msg.type() === "error" &&
          /content security policy/i.test(msg.text())
        )
          rejected.push(
            /wasm|webassembly/i.test(msg.text())
              ? "WebAssembly blocked by CSP"
              : "CSP violation",
          );
      });
      await p.route("**/*", (r) => {
        const u = new URL(r.request().url());
        if (
          u.origin === origin &&
          !u.search &&
          r.request().method() === "GET" &&
          ["document", "script", "stylesheet", "image"].includes(
            r.request().resourceType(),
          )
        )
          return r.continue();
        rejected.push("network");
        return r.abort();
      });
      await p.addInitScript(`{
    const sample=()=>{
     const nodes=[...document.getAnimations(),...Array.from(document.querySelectorAll("*")).flatMap(n=>n.shadowRoot?.getAnimations()??[])]
     for(const a of nodes){
      const effect=a.effect
      if(Math.abs(effect?.getTiming().duration-480)<.1&&effect.getKeyframes().some(k=>Number(k.opacity)===0))document.documentElement.dataset.fade="yes"
     }
     if(performance.now()<1400)requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
   }`);
      try {
        await p.goto(url);
        await visual(p, title);
        if (row.id === "site") {
          if (!touch)
            await p
              .locator("html[data-fade=yes]")
              .waitFor({ state: "attached", timeout: 1700 })
              .catch(() => {
                throw Error("Missing 480ms entry fade");
              });
          else {
            await p.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                ),
            );
            assert(
              !(await p.locator("html").getAttribute("data-fade")),
              "Reduced motion must suppress fade",
            );
          }
        }
        await p.waitForFunction(() =>
          document
            .getAnimations()
            .every(
              (a) =>
                !Number.isFinite(a.effect?.getComputedTiming().endTime) ||
                a.playState === "finished" ||
                a.playState === "idle",
            ),
        );
        await shot(p, dir, row, String(width));
        await flow(p.locator("body"), row, touch);
        assert.equal(new URL(p.url()).pathname, b.path);
        await visual(p, b.detail);
        await p.goto(origin + b.path);
        await visual(p, b.detail);
        await shot(p, dir, row, width + "-detail");
        const back = p.getByRole("link", { name: "Back home", exact: true });
        if (touch) await back.tap();
        else await back.press("Enter");
        await p.getByText(title, { exact: true }).waitFor();
        assert.equal(p.url(), url);
        assert.deepEqual(rejected, [], "Network write or browser error");
      } catch (e) {
        await shot(p, dir, row, width + "-failure").catch(() => {});
        if (rejected.length)
          throw Error("Preview failed (" + rejected.join(", ") + ")", {
            cause: e,
          });
        throw e;
      } finally {
        await p.close();
      }
    }
    row.checks.push(
      "1440 keyboard",
      "390 touch reduced motion",
      "two direct URLs and return link",
      "title hierarchy, palette and fit",
      "no external requests",
      row.id === "site"
        ? "480ms entry fade"
        : "exclusive selection and email validation",
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
}
