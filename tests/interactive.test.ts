import { test, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, mkdtempSync } from "node:fs";
import { Service } from "../src/server/service";
import type { Actor } from "../src/server/db";
import { showroom } from "../fixtures/showroom";
import { concepts } from "../fixtures/concepts";
import { changePage, flow, upgrade, projectPatch } from "../src/shared/flow";
import { geometry } from "../src/shared/glb";
import { mergeEdits, patch } from "../src/web/draft";

const agent: Actor = { actor: "codex", repo: "demo", role: "agent" },
  reviewer: Actor = { actor: "reviewer1", repo: "demo", role: "maintainer" };
const ref = "/assets/" + "b".repeat(64) + ".png";
let s: Service;
const call = (input: unknown) => s.call(agent, input);
const view = (id = "onda", rev?: number) =>
  call({ op: "read", id, rev, full: true }).design;
const edit = (set: Record<string, unknown>, base = 1) =>
  call({ op: "patch", base, id: "onda", set });
beforeEach(() => {
  mkdirSync(".local", { recursive: true });
  s = new Service(mkdtempSync(".local/interactive-"));
  s.provision();
  s.run("INSERT INTO asset_blobs VALUES(?,?)", "demo", ref);
  call(showroom(ref));
});
afterEach(() => s.db.close());

test("empty canvas accepts linked arbitrary sized frames and validates geometry", () => {
  const id = "canvas";
  call({
    op: "patch",
    id,
    base: 0,
    set: { "/project": { name: "Blank", brief: "" } },
  });
  expect(view(id).variants).toEqual({});
  const v = {
    name: "Product",
    start: "index",
    order: ["index", "item"],
    screens: {
      index: {
        name: "Index",
        frame: { x: -800, y: 22, w: 677, h: 943 },
        route: "/",
        root: "cta",
        nodes: { cta: { t: "link", text: "Open", to: "@item" } },
      },
      item: {
        name: "Item",
        frame: { x: 0, y: 0, w: 1102, h: 1200 },
        route: "/item",
        root: "main",
        nodes: { main: { t: "stack", children: [] } },
      },
    },
  };
  call({ op: "patch", id, base: 1, set: { "/variants/product": v } });
  expect(flow(view(id), "product").edges[0].end).toBe("item");
  for (const invalid of [{ w: 0 }, { x: -1000001 }, { h: 1.5 }, { w: 16385 }])
    expect(() =>
      call({
        op: "patch",
        id,
        base: 2,
        set: {
          "/variants/product/screens/index/frame": {
            ...v.screens.index.frame,
            ...invalid,
          },
        },
      }),
    ).toThrow();
  const pin = { id, variant: "product", rev: 2 };
  const { task } = s.call(reviewer, { op: "approve", ...pin, mode: "build" });
  expect(call({ op: "handoff", task, ...pin }).variants.product).toEqual(v);
});

test("v1 can be upgraded without changing the original approval", () => {
  call(concepts(ref));
  const { task } = s.call(reviewer, {
    op: "approve",
    rev: 1,
    id: "alpine",
    variant: "a",
    mode: "build",
  });
  const change = {
    op: "patch",
    base: 1,
    id: "alpine",
    set: upgrade(view("alpine")),
  };
  expect(() => call(change)).toThrow("FORBIDDEN");
  s.call(reviewer, change);
  expect(view("alpine").v).toBe(2);
  expect(view("alpine", 1).v).toBe(1);
  expect(
    call({ op: "handoff", task, id: "alpine", variant: "a", rev: 1 }).v,
  ).toBe(1);
  expect(view("alpine").variants.a.outside).toEqual(["/signup"]);
});
test("atomic page redirects and orphan detection stay concept-local", () => {
  const d = view();
  expect(flow(d, "day").unreachable).toEqual([]);
  edit(changePage(d, "day", "inquiry", "/hello"));
  expect(view().variants.night.screens.inquiry.route).toBe("/inquiry");
  const v = view().variants.day;
  v.screens.about = {
    ...v.screens.confirmation,
    name: "About",
    route: "/about",
  };
  v.order.push("about");
  edit({ "/variants/day": v }, 2);
  expect(flow(view(), "day").unreachable).toContain("about");
  edit(changePage(view(), "day", "about", null, "home"), 3);
  expect(view().variants.day.screens.about).toBeUndefined();
  expect(() =>
    edit(
      {
        "/variants/day/screens/gallery/nodes/media/hotspots/shade/to": "@gone",
      },
      4,
    ),
  ).toThrow();
  expect(view().rev).toBe(4);
});
test("invalid references, bounded motion, and hotspot overrides fail atomically", () => {
  for (const [path, value] of Object.entries({
    "/timelines/fade/duration": -1,
    "/timelines/rise/from/opacity": 2,
    "/variants/day/screens/home/transition": "missing",
    "/variants/day/screens/home/nodes/media/scene": "gone",
    "/variants/day/screens/gallery/nodes/media/hotspots/shade/label": " ",
    "/variants/day/screens/gallery/nodes/media/hotspots/shade/at": {
      "768": { x: 80, y: 20, w: 30, h: 50 },
    },
    "/scenes/sola/camera/distance": 100,
    "/scenes/sola/objects/shade/position": [0, 0, 1e9],
    "/scenes/sola/objects/shade/shader": "custom",
    "/scenes/sola/markers/shade/object": "missing",
    "/actions/send/to": "@missing",
    "/variants/night/start": "lost",
  }))
    expect(() => edit({ [path]: value })).toThrow();
  expect(view().rev).toBe(1);
});
test("locked target, mapped shared geometry and single concept hotspot sync", () => {
  const approval = {
    op: "approve",
    id: "onda",
    variant: "day",
    rev: 1,
    mode: "build",
    target: "showroom",
  };
  const { task } = s.call(reviewer, approval);
  const pin = { task, id: "onda", variant: "day", rev: 1 };
  const h = call({ op: "handoff", ...pin });
  expect(h.assets.still).toEqual(ref);
  expect(h.folder).toBe("showroom");
  const map = {
    "home/media": { file: "showroom/App.tsx", anchor: "Lamp" },
    "gallery/media": { file: "showroom/App.tsx", anchor: "Card" },
  };
  call({
    op: "record_build",
    ...pin,
    ref: "a".repeat(40),
    checks: ["tested"],
    map,
  });
  const hotspot = "/variants/day/screens/gallery/nodes/media/hotspots/shade/to",
    scene = "/scenes/sola/objects/shade/metal";
  edit({
    [hotspot]: "@inquiry",
    [scene]: 0.2,
    "/variants/night/name": "Other",
  });
  const sync = { ...approval, rev: 2, mode: "sync" };
  expect(() => s.call(reviewer, { ...sync, target: "root" })).toThrow(
    "TARGET_LOCKED",
  );
  const second = s.call(reviewer, sync);
  call({ op: "handoff", ...pin, rev: 2, task: second.task });
  const { edits } = call({
    op: "changes",
    id: "onda",
    variant: "day",
    task: second.task,
    from: 1,
    to: 2,
  });
  expect(edits).toHaveLength(2);
  expect(edits).toContainEqual(
    expect.objectContaining({ path: scene, source: map["home/media"] }),
  );
  expect(edits).toContainEqual(
    expect.objectContaining({ path: hotspot, source: map["gallery/media"] }),
  );
});
test("new nested records can be edited before saving", () => {
  call(projectPatch("blank", "Desk", "A writing desk"));
  const base = view("blank");
  const path = "/variants/a/screens/home/nodes/main/hotspots";
  const edits = mergeEdits(
    {
      [path]: {
        spot: {
          to: "@home",
          label: "First",
          box: { x: 0, y: 0, w: 30, h: 25 },
        },
      },
    },
    { [path + "/spot/label"]: "Last" },
  );
  call({ op: "patch", id: "blank", base: 1, ...patch(base, edits) });
  expect(
    view("blank").variants.a.screens.home.nodes.main.hotspots.spot.label,
  ).toBe("Last");
});
test("GLB decoder accepts a bounded mesh, rejects external references and malformed buffers", () => {
  function triangle(uri?: string) {
    const json = Buffer.from(
      JSON.stringify({
        asset: { version: "2.0" },
        buffers: [{ byteLength: 36, uri }],
        bufferViews: [{ buffer: 0, byteLength: 36 }],
        accessors: [
          { bufferView: 0, type: "VEC3", componentType: 5126, count: 3 },
        ],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      }).padEnd(400),
    );
    const bytes = Buffer.alloc(464);
    for (const [n, value] of [
      [0, 0x46546c67],
      [4, 2],
      [8, 464],
      [12, 400],
      [16, 0x4e4f534a],
      [420, 36],
      [424, 0x004e4942],
    ])
      bytes.writeUInt32LE(value, n);
    json.copy(bytes, 20);
    bytes.writeFloatLE(1, 440);
    bytes.writeFloatLE(1, 456);
    return bytes;
  }
  expect(geometry(triangle()).positions).toHaveLength(9);
  expect(s.model("demo", triangle())).toMatch(/\.glb$/);
  expect(() => s.model("demo", triangle("https://example.com"))).toThrow();
  expect(() => s.model("demo", triangle().subarray(0, 38))).toThrow();
});
