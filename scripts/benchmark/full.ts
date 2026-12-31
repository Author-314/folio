import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Service } from "../../src/server/service.ts";
import { serve } from "../../src/server/http.ts";
import { projectPatch } from "../../src/shared/flow.ts";
import { once } from "node:events";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { buildBrief, implementBatch } from "../implement.ts";
import { git } from "../setup.ts";
import { model, effort, hash, type Call } from "./meter.ts";

const atlas =
  '@@atlas.html: Build Field Atlas. Full-bleed golden mountain lake photo (supplied ./alps.jpg), oversized white h1 Lauberhorn Ridge, cream glass cards, amber highlights. Include route metrics and "Illustrative route" disclaimer. A button named "Topo map" switches the background to an original SVG contour map with a winding trail, "Landscape" returns. Include a visible elevation graph and buttons Forest, Lake, Summit updating a marker, elevation and descriptive field note. "Save trail" toggles to "Saved" and persists in localStorage.';
const cast =
  '@@cast.html: Build Cast & Render. Warm paper, bold editorial type, one h1, three scroll-linked chapters about continuous form, fluting and finish with captions. Use an inline module importing * as THREE and named GLTFLoader from "./lib.js" (supplied standard Three r188 and GLTFLoader exports). Load "./knot.glb" and show a large well-lit cream 3D sculpture fitting the view. Use real WebGL, camera and lights, drag rotation and keyboard arrows, scroll rotation, buttons Porcelain, Clay, Graphite for live material selection, and a link to download the GLB. No auto-spin.\n@@model.py: Create the original fluted torus trefoil sculpture for that site procedurally in Blender 5.3 via bpy mesh.from_pydata. Use a closed parametric trefoil tube with ribs across its cross section, smooth shading, outward normals, centered around origin, roughly 2 units wide. One mesh, 6000–19000 vertices, triangulated or quads, under 50000 triangles. Use bpy.ops.wm.read_factory_settings(use_empty=True). Import only bpy, math, mathutils and sys. Output folder is sys.argv[-1] (absolute, no trailing slash). Save with bpy.ops.wm.save_as_mainfile(filepath=folder+"/knot.blend") and bpy.ops.export_scene.gltf(filepath=folder+"/knot.glb",export_format="GLB",export_materials="NONE",export_normals=False,export_texcoords=False,export_animations=False). No other I/O, imports or side effects.';
mkdirSync(".local", { recursive: true });
const root = mkdtempSync(resolve(".local", "full-"));
console.log(root);
const routes = ["blood", "direct"];
const jobs = Array.from({ length: 3 }, (_, i) =>
  routes.map((_, k) => ({
    route: routes[(k + i) % routes.length],
    round: i + 1,
    order: k,
  })),
)
  .flat()
  .filter((job) => job.round >= Number(process.argv[2] || 1));
let port = 4540;
async function approved(dir: string, port: number, id: string, brief: string) {
  const db = new Service(dir);
  db.provision();
  const server = serve(db, port);
  const client = new Client({ name: "full-build", version: "1" });
  const key = (role: string) =>
    readFileSync(join(dir, role + ".key"), "utf8").trim();
  try {
    await once(server, "listening");
    await client.connect(
      new StreamableHTTPClientTransport(
        new URL("http://127.0.0.1:" + port + "/mcp"),
        {
          requestInit: { headers: { Authorization: "Bearer " + key("agent") } },
        },
      ),
    );
    async function op(args: any) {
      const r = await client.callTool({ name: "design", arguments: args });
      const s = (r.content as any)[0].text;
      assert(!r.isError, s);
      return JSON.parse(s);
    }
    const { rev } = await op(projectPatch(id, id, brief));
    const { task } = db.call(db.auth(key("reviewer")), {
      op: "approve",
      id,
      rev,
      variant: "a",
      mode: "build",
      target: "showroom",
    });
    const h = await op({ op: "handoff", id, rev, task, variant: "a" });
    assert.equal(h.project.brief, brief);
    return buildBrief(h);
  } finally {
    await client.close();
    server.closeAllConnections();
    server.close();
    db.db.close();
  }
}
async function run(job: (typeof jobs)[number]) {
  const { route, round } = job,
    dir = join(root, route + "-" + round);
  mkdirSync(dir);
  const batched = route === "blood";
  const briefs = batched
    ? [
        await approved(join(dir, "atlas-state"), port++, "atlas", atlas),
        await approved(join(dir, "cast-state"), port++, "cast", cast),
      ]
    : [atlas, cast];
  const groups = batched ? [briefs] : briefs.map((b) => [b]);
  const calls: Call[] = [];
  const row = {
    ...job,
    model,
    effort,
    source: batched ? git(".", "rev-parse", "HEAD") : null,
    briefs: briefs.map(hash),
    calls,
  };
  for (const [i, group] of groups.entries()) {
    const cwd = join(dir, "empty" + i);
    mkdirSync(cwd);
    git(cwd, "init", "-b", "main");
    console.log(route, round, i);
    try {
      const out = await implementBatch(cwd, group, calls);
      writeFileSync(join(dir, "answer" + i + ".txt"), out);
      for (const m of out.matchAll(
        /^@@(atlas\.html|cast\.html|model\.py)[ \t]*\r?\n([\s\S]*?)(?=^@@|(?![\s\S]))/gm,
      )) {
        writeFileSync(join(dir, m[1]), m[2].trim() + "\n", { flag: "wx" });
      }
      assert(calls.at(-1)?.usage);
    } finally {
      writeFileSync(join(dir, "meter.json"), JSON.stringify(row, null, 2));
    }
  }
  for (const file of ["atlas.html", "cast.html", "model.py"])
    assert(readFileSync(join(dir, file), "utf8").trim(), "Empty output: " + file);
  console.log(route, round, "generated");
}
await Promise.all(
  [0, 1].map(async () => {
    while (jobs.length) await run(jobs.shift()!);
  }),
);
