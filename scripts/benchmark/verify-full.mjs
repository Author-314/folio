// Run only after reviewing the generated Python and exporting the models in Blender.
import { chromium } from "playwright";
import express from "express";
import { build } from "esbuild";
import { once } from "node:events";
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { resolve, join, basename } from "node:path";
import assert from "node:assert/strict";
import { geometry } from "../../src/shared/glb.ts";
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_PATH ??
    "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe",
  args: ["--enable-unsafe-swiftshader"],
});
const lib = await build({
  stdin: {
    contents:
      'export * from "three";export {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";',
    resolveDir: process.cwd(),
  },
  format: "esm",
  bundle: true,
  minify: true,
  write: false,
});
async function verify(dir) {
  const { positions, indices } = geometry(readFileSync(join(dir, "knot.glb")));
  assert(positions.length >= 18000 && indices.length > 0);
  assert(readFileSync(join(dir, "knot.blend")).length > 1000);
  writeFileSync(join(dir, "lib.js"), lib.outputFiles[0].contents);
  copyFileSync(
    process.env.ATLAS_PHOTO || ".local/field-sites/atlas/assets/alps.jpg",
    join(dir, "alps.jpg"),
  );
  const server = express()
    .use((req, res, next) => {
      res.set(
        "Content-Security-Policy",
        "default-src 'none';script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';connect-src 'self';img-src 'self' data:;base-uri 'none';form-action 'none'",
      );
      if (
        ![
          "/atlas.html",
          "/cast.html",
          "/alps.jpg",
          "/knot.glb",
          "/lib.js",
        ].includes(req.path)
      )
        return res.sendStatus(404);
      next();
    })
    .use(express.static(dir))
    .listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  const results = [];
  try {
    for (const id of ["atlas", "cast"])
      for (const width of [1440, 390]) {
        const p = await browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 900 },
          hasTouch: width === 390,
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        p.setDefaultTimeout(5000);
        const errors = [];
        await p.route("**/*", (r) =>
          r
            .request()
            .url()
            .startsWith(base + "/") && r.request().method() === "GET"
            ? r.continue()
            : r.abort(),
        );
        p.on("pageerror", (e) => errors.push(e.message));
        const fire = async (name) => {
          const el = p
            .getByRole("button", { name: new RegExp(name, "i") })
            .first();
          await (width === 390 ? el.tap() : el.click());
        };
        const t = performance.now();
        try {
          const loaded = p
            .waitForResponse(
              (r) =>
                r.url().endsWith(id === "cast" ? "knot.glb" : "alps.jpg") &&
                r.ok(),
            )
            .then(
              () => true,
              () => false,
            );
          await p.goto(base + "/" + id + ".html");
          assert(await loaded, "asset did not load");
          await p
            .locator(id === "cast" ? "canvas" : "h1")
            .first()
            .waitFor();
          await p.evaluate(
            () =>
              new Promise((r) =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
          );
          const ms = Math.round(performance.now() - t);
          await p.screenshot({ path: join(dir, id + "-" + width + ".png") });
          assert(
            await p.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 2,
            ),
            "horizontal overflow",
          );
          if (id === "atlas") {
            await fire("Topo map");
            await fire("Landscape");
            await fire("Lake");
            await fire("Summit");
            await fire("Forest");
            await fire("Save trail");
            await p.reload();
            await p.getByText("Saved", { exact: false }).first().waitFor();
          } else {
            const canvas = p.locator("canvas").first();
            await canvas.scrollIntoViewIfNeeded();
            await p.waitForTimeout(350);
            const before = await canvas.screenshot();
            await canvas.press("ArrowRight");
            await p.waitForTimeout(350);
            const turned = await canvas.screenshot();
            assert(!before.equals(turned), "no keyboard rotation");
            const box = await canvas.boundingBox();
            const x = box.x + box.width * 0.45,
              y = box.y + box.height * 0.5;
            await p.mouse.move(x, y);
            await p.mouse.down();
            await p.mouse.move(x + 45, y + 20, { steps: 6 });
            await p.mouse.up();
            await p.waitForTimeout(350);
            const dragged = await canvas.screenshot();
            assert(!turned.equals(dragged), "no drag rotation");
            await fire("Clay");
            await fire("Graphite");
            await p.waitForTimeout(350);
            assert(
              !dragged.equals(await canvas.screenshot()),
              "no material change",
            );
            await fire("Porcelain");
            assert(await p.locator('a[href$=".glb"]').count());
          }
          assert.deepEqual(errors, []);
          results.push({ id, width, ms, pass: true });
        } catch (e) {
          results.push({
            id,
            width,
            pass: false,
            error: e.message.slice(0, 180),
            errors,
          });
        } finally {
          await p.close();
        }
      }
  } finally {
    server.closeAllConnections();
    server.close();
  }
  writeFileSync(
    join(dir, "checks.json"),
    JSON.stringify(
      {
        vertices: positions.length / 3,
        triangles: indices.length / 3,
        results,
      },
      null,
      2,
    ),
  );
  console.log(
    dir,
    results.map((r) => (r.pass ? r.ms : r.error.slice(0, 76))),
  );
  if (results.some((r) => !r.pass)) process.exitCode = 1;
}
try {
  const dirs = process.argv.slice(2).flatMap((root) => {
    const route = /^(blood|direct)-\d+$/;
    return route.test(basename(root))
      ? [resolve(root)]
      : readdirSync(root)
          .filter((n) => route.test(n))
          .map((n) => resolve(root, n));
  });
  assert(dirs.length, "Supply a full benchmark directory");
  for (const dir of dirs) await verify(dir);
} finally {
  await browser.close();
}
