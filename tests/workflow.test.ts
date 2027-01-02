import { test, expect, beforeEach, afterEach } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { Service } from "../src/server/service.ts";
import { concepts } from "../fixtures/concepts.ts";
import { type Actor } from "../src/server/db.ts";
import schema from "../design.schema.json";
const actor: Actor = { actor: "codex", repo: "demo", role: "agent" },
  user: Actor = { actor: "reviewer1", repo: "demo", role: "maintainer" };
const call = (o: any) => db.call(actor, o),
  id = "alpine",
  variant = "a",
  ref = "1".repeat(40);
const create = { ...concepts("/lake"), key: "create" };
const full = (rev?: number) => call({ op: "read", id, full: true, rev });
const patch = (base: number, set: any, remove?: string[]) =>
  call({ op: "patch", id, base, set, remove });
const approve = (rev: number, mode = "build") =>
  db.call(user, { op: "approve", id, variant, rev, mode });
const claim = (rev: number, mode = "build") => {
  const task = approve(rev, mode).task,
    pin = { task, id, variant, rev };
  call({ op: "handoff", ...pin });
  return pin;
};
const receipt = (pin: any) => ({
  op: "record_build",
  ...pin,
  checks: ["route"],
  ref,
  map: { "home/cta": { file: "src/Home.tsx", anchor: "HeroCTA" } },
});
let db: Service;
beforeEach(() => {
  mkdirSync(".local", { recursive: true });
  db = new Service(mkdtempSync(".local/unit-"));
  db.provision();
  db.run("INSERT INTO asset_blobs VALUES('demo','/lake')");
  call(create);
});
afterEach(() => db.db.close());
test("embedded contract and example remain usable", () => {
  const blocks = readFileSync("design-agent-build-prompt.md", "utf8")
    .replaceAll("\r\n", "\n")
    .split("```json\n")
    .slice(1)
    .map((b) => JSON.parse(b.split("```")[0]));
  expect(blocks.at(-1)).toEqual(schema);
  expect(call(blocks[1]).rev).toBe(1);
  expect(
    call({ op: "read", id: "d1", variant: "a", screen: "home", node: "title" })
      .value.text,
  ).toBe("Make room for ideas");
});
const prefix = "/variants/a/screens/home/nodes/";
test("only the active writer can report bounded, structured progress without advancing the pin", () => {
  const pin = claim(1);
  const before = full();
  const progress = {
    op: "progress",
    ...pin,
    event: { kind: "testing", check: "unit" },
  };
  db.run("INSERT INTO actors(actor,role) VALUES('other','agent')");
  db.run("INSERT INTO repo_access VALUES('other','demo')");
  expect(() => db.call({ ...actor, actor: "other" }, progress)).toThrow(
    "NOT_CLAIMED",
  );
  for (const file of [
    "../x.ts",
    "C:/x.ts",
    "src/.env",
    "credentials.json",
    "private.key",
    "a".repeat(64) + ".ts",
    "src/file.ts\nsecret",
  ]) {
    expect(() =>
      call({ ...progress, event: { kind: "changed", file } }),
    ).toThrow();
  }
  for (const extra of [
    { key: "retry" },
    { detail: "log" },
    { event: { kind: "passed", check: "raw output" } },
    { rev: 2 },
  ])
    expect(() => call({ ...progress, ...extra })).toThrow();
  for (let i = 0; i < 48; i++) call(progress);
  expect(
    db.one("SELECT count(*) n FROM task_events WHERE status='testing'")!.n,
  ).toBe(40);
  expect(full()).toEqual(before);
  approve(1);
  expect(() => call(progress)).toThrow("Check tasks");
  expect(db.board(user, id).events.map((e: any) => e.status)).toEqual([
    "queued",
  ]);
});
test("rejected candidates never affect the document", () => {
  const before = full();
  for (const [path, value] of Object.entries({
    [prefix + "page/children"]: ["header", "page"],
    [prefix + "intro/children"]: ["title", "cta"],
    [prefix + "title/children"]: [],
    [prefix + "title/asset"]: "alps",
    [prefix + "cta/to"]: "//evil.test",
    [prefix + "cta/style/color"]: "url(https://example.com)",
    [prefix + "cta/style/position"]: "fixed",
    [prefix + "landscape/asset"]: "missing",
    "/components/bad": {
      root: "a",
      nodes: { a: { t: "instance", component: "bad" } },
    },
    "/tokens/pine": "expression(1)",
    "/assets/alps": "file:///secret",
    "/approvals": {},
    "/repo": "other",
    [prefix + "intro/children/0"]: "cta",
    "/variants/b/name/no": "x",
    "/variants/a/__proto__": {},
    "/variants": {},
  }))
    expect(() => patch(1, { [path]: value })).toThrow();
  expect(() => patch(1, {}, ["/variants/c"])).toThrow();
  expect(() =>
    patch(1, { "/variants/a": {}, "/variants/a/name": "A" }),
  ).toThrow();
  expect(() => call({ op: "describe", role: "maintainer" })).toThrow();
  expect(() =>
    db.call({ ...actor, repo: "other" }, { op: "read", id }),
  ).toThrow();
  expect(full()).toEqual(before);
});
test("history, retries, no-op, stale review and variant lifecycle", () => {
  expect(patch(1, { "/variants/a/name": "Panorama" }).rev).toBe(1);
  const task = approve(1);
  patch(1, {}, ["/variants/b"]);
  expect(() => patch(1, {})).toThrow("Draft has changed");
  expect(() => approve(1)).toThrow("Review the latest");
  expect(() => patch(2, { "/variants/b": create.set["/variants/b"] })).toThrow(
    "VARIANT_REUSED",
  );
  expect(() =>
    patch(2, { "/variants": { c: create.set["/variants/b"] } }),
  ).toThrow("VARIANT_LOCKED");
  const dir = db.dir;
  db.db.close();
  db = new Service(dir);
  expect(call(create).rev).toEqual(1);
  expect(() => call({ ...create, base: 2 })).toThrow("KEY_REUSED");
  expect(full(1)).toMatchObject({
    reviewOmitted: true,
    design: { rev: 1, approvals: {}, builds: {} },
  });
  expect(full().design.approvals.a.rev).toBe(1);
  expect(call({ op: "tasks" }).tasks[0].task).toBe(task.task);
  expect(
    JSON.parse(
      db.one<{ edit: string }>("SELECT edit FROM design_edits WHERE rev=2")!
        .edit,
    ),
  ).not.toHaveProperty("new");
});
test("claim ownership, supersession, failure and same-ref compare-and-set", () => {
  const pin = claim(1);
  db.run("INSERT INTO actors(actor,role) VALUES('other','agent')");
  db.run("INSERT INTO repo_access VALUES('other','demo')");
  expect(() =>
    db.call({ ...actor, actor: "other" }, { op: "handoff", ...pin }),
  ).toThrow("NOT_CLAIMED");
  call({ ...create, key: "another", id: "other" });
  const another = db.call(user, {
    op: "approve",
    id: "other",
    variant,
    mode: "build",
    rev: 1,
  });
  expect(() =>
    call({ op: "handoff", ...pin, id: "other", task: another.task }),
  ).toThrow("CHECKOUT_BUSY");
  for (const file of [
    "../x",
    "C:/x",
    "a\\b",
    "/absolute",
    ".git/config",
    "x//b",
  ])
    expect(() =>
      call({ ...receipt(pin), map: { "home/cta": { file, anchor: "x" } } }),
    ).toThrow();
  const first = call(receipt(pin));
  const stale = claim(1, "sync"),
    active = claim(1, "sync");
  expect(() => call(receipt(stale))).toThrow("Check tasks");
  expect(() =>
    call({ op: "changes", id, variant, task: stale.task, from: 1, to: 1 }),
  ).toThrow();
  call({
    op: "report_failure",
    ...active,
    reason: "check_failed",
    detail: "CTA missing",
  });
  expect(full().receipt).toBe(first.receipt);
  expect(full().task.status).toBe("blocked");
  const same = claim(1, "sync");
  expect(call({ ...receipt(same), map: undefined }).receipt).not.toEqual(
    first.receipt,
  );
  const race = claim(1, "sync");
  db.run("UPDATE designs SET currentReceipt=? WHERE id=?", first.receipt, id);
  expect(() => call(receipt(race))).toThrow("Check tasks");
});
test("shared closure and provenance include affected instances and exclude unrelated edits", () => {
  patch(1, {
    "/components/card": {
      root: "text",
      nodes: {
        text: { t: "text", text: "Hi", style: { color: { token: "pine" } } },
      },
    },
    [prefix + "subtitle"]: { t: "instance", component: "card" },
    "/tokens/extra": "red",
  });
  call(receipt(claim(2)));
  patch(2, {
    "/tokens/pine": "#334455",
    "/tokens/extra": "blue",
    "/variants/b/name": "Different",
    "/components/card/nodes/text/text": "Updated",
    [prefix + "intro/children"]: ["cta", "title", "subtitle"],
  });
  const { task } = claim(3, "sync");
  const { edits } = call({ op: "changes", task, variant, id, from: 2, to: 3 });
  expect(edits).toHaveLength(3);
  expect(edits).toContainEqual(
    expect.objectContaining({
      path: "/tokens/pine",
      actors: ["codex"],
      instances: expect.arrayContaining(["home/subtitle", "home/cta"]),
      source: { file: "src/Home.tsx", anchor: "HeroCTA" },
    }),
  );
  expect(edits).toContainEqual(
    expect.objectContaining({
      path: "/components/card/nodes/text/text",
      unmapped: true,
    }),
  );
});
test("two connections see the same claim, and SQL rejects invalid state changes", () => {
  const other = new Service(db.dir);
  try {
    const queued = approve(1);
    const pin = { id, variant, rev: 1, task: queued.task };
    expect(() =>
      other.run("UPDATE implementation_tasks SET status='completed'"),
    ).toThrow("Invalid task transition");
    expect(() =>
      other.run(
        "INSERT INTO build_receipts(task,build) VALUES(?,?)",
        queued.task,
        JSON.stringify({ rev: 1 }),
      ),
    ).toThrow("Receipt does not match active claim");
    call({ op: "handoff", ...pin });
    expect(other.call(actor, { op: "tasks" }).tasks[0].status).toBe("claimed");
    const build = { ...receipt(pin), key: "retry" };
    const saved = other.call(actor, build);
    expect(call(build)).toEqual(saved);
    expect(db.one("SELECT COUNT(*) n FROM build_receipts")!.n).toBe(1);
    expect(() => db.run("UPDATE designs SET chosen='b'")).toThrow(
      "Implementation target is immutable",
    );
    expect(db.all("PRAGMA foreign_key_check")).toEqual([]);
  } finally {
    other.db.close();
  }
});

test("opening an unknown newer version never downgrades it", () => {
  db.run("PRAGMA user_version=999");
  expect(() => new Service(db.dir)).toThrow("Upgrade Folio");
  expect(db.one("PRAGMA user_version")!.user_version).toBe(999);
});
