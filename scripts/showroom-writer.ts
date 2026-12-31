import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import {
  copyFileSync,
  readFileSync,
  realpathSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
} from "node:fs";
import { git, commit } from "./setup.ts";
import {
  assign,
  pointer,
  type Design,
  type Locations,
} from "../src/shared/design";
import type { Edit } from "../src/server/domain";

type Handoff = Design & {
  folder: string;
  variant: string;
  prior?: Design["builds"][string];
};
export const file = "showroom/design.json";
function root(target: string, h: Handoff) {
  assert.equal(h.folder, "showroom");
  assert.equal(realpathSync(target), resolve(target));
  assert.equal(
    realpathSync(git(target, "rev-parse", "--show-toplevel")),
    target,
  );
  return join(target, h.folder);
}
const json = (data: unknown) => JSON.stringify(data, null, 2) + "\n";

export async function implement(
  dir: string,
  target: string,
  origin: string,
  h: Handoff,
) {
  const app = root(target, h);
  assert.equal(git(target, "status", "--porcelain"), "");
  const {
    variants,
    assets,
    actions,
    tokens,
    timelines,
    components,
    scenes,
    project,
  } = h;
  const map: Locations = {};
  for (const [screen, page] of Object.entries(variants[h.variant].screens))
    for (const node of Object.keys(page.nodes)) {
      map[screen + "/" + node] = {
        file,
        anchor:
          "/variants/" + h.variant + "/screens/" + screen + "/nodes/" + node,
      };
    }
  mkdirSync(app);
  for (const folder of ["web", "shared", "public/assets"])
    mkdirSync(join(app, folder), { recursive: true });
  for (const path of [
    "shared/glb.ts",
    "shared/blood.ts",
    "shared/runtime.ts",
    "shared/compiled.ts",
    "shared/flow.ts",
    "shared/design.ts",
    "web/Preview.tsx",
    "web/Scene.tsx",
    "web/motion.ts",
  ])
    copyFileSync(join(import.meta.dirname, "../src", path), join(app, path));
  copyFileSync(
    join(import.meta.dirname, "../fixtures/storefront.tsx"),
    join(app, "main.tsx"),
  );
  const pkg = JSON.parse(
    readFileSync(join(import.meta.dirname, "../package.json"), "utf8"),
  );
  writeFileSync(
    join(app, "package.json"),
    json({
      private: true,
      type: "module",
      scripts: {
        build: "node node_modules/vite/bin/vite.js build",
        preview:
          "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4321 --strictPort",
      },
      dependencies: {
        react: pkg.dependencies.react,
        "react-dom": pkg.dependencies["react-dom"],
        three: pkg.dependencies.three,
        vite: pkg.devDependencies.vite,
      },
    }),
  );
  writeFileSync(join(app, ".gitignore"), "node_modules/\ndist/\n");
  writeFileSync(
    join(app, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Onda</title><body style="margin:0;background:#faf8f3"><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>',
  );
  for (const path of new Set(Object.values(assets))) {
    assert.match(path, /^\/assets\/[a-f0-9]{64}\.(png|glb)$/);
    const response = await fetch(origin + path, {
      headers: {
        Authorization: "Bearer " + readFileSync(join(dir, "agent.key"), "utf8"),
      },
      redirect: "error",
    });
    assert(response.ok);
    writeFileSync(
      join(app, "public", path),
      Buffer.from(await response.arrayBuffer()),
      { flag: "wx" },
    );
  }
  writeFileSync(
    join(target, file),
    json({
      v: 2,
      project,
      variants,
      assets,
      actions,
      tokens,
      timelines,
      components,
      scenes,
    }),
  );
  return {
    map,
    ref: commit(
      target,
      "Build approved Onda showroom and five routes",
      h.folder,
    ),
  };
}
export function updateSite(
  target: string,
  h: Handoff,
  edit: Edit & { source?: Locations[string]; sources?: Locations[string][] },
) {
  const app = root(target, h),
    path = join(target, file);
  assert.equal(realpathSync(app), app);
  assert.equal(realpathSync(path), path);
  assert.equal(lstatSync(path).nlink, 1);
  assert.equal((edit.source ?? edit.sources?.[0])?.file, file);
  assert(h.prior && /^[a-f0-9]{40}$/.test(h.prior.ref));
  if (git(target, "diff", h.prior.ref, "--", file))
    throw Error("Overlapping changes to showroom/design.json");
  const content = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(pointer(content, edit.path), edit.old);
  assign(content, edit.path, edit.new);
  writeFileSync(path, json(content));
  return commit(target, "Tune the approved page entry timing", file);
}
