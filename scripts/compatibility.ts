// Read the original database through a read-only connection. All application
// operations, including opening the old service, run on a disposable backup.
import assert from "node:assert/strict";
import { DatabaseSync, backup } from "node:sqlite";
import { mkdtempSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { Service } from "../src/server/service.ts";
import type { Actor } from "../src/server/db.ts";
const original = resolve(process.argv[2] ?? ".local/compat-b4606ea");
const sourceDir = resolve(
  process.argv[3] ??
    (process.argv[2] ? join(original, ".local/demo") : ".local/demo"),
);
const source = new DatabaseSync(join(sourceDir, "folio.sqlite"), {
  readOnly: true,
});
const Original = (
  await import(pathToFileURL(join(original, "src/server/service.ts")).href)
).Service as typeof Service;
mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(".local/compat-");
function state(db: DatabaseSync) {
  assert.equal(
    db.prepare("PRAGMA integrity_check").get()?.integrity_check,
    "ok",
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  return {
    version: db.prepare("PRAGMA user_version").get()?.user_version,
    rows: db
      .prepare("SELECT id,rev,content FROM design_revisions ORDER BY id,rev")
      .all(),
    heads: db.prepare("SELECT * FROM designs ORDER BY id").all(),
    receipts: db.prepare("SELECT * FROM build_receipts ORDER BY receipt").all(),
  };
}
let legacy: Service | undefined;
try {
  const before = state(source);
  assert.equal(before.version, 4);
  assert.ok(before.rows.length);
  await backup(source, join(dir, "folio.sqlite"));
  cpSync(join(sourceDir, "assets"), join(dir, "assets"), { recursive: true });
  const reviewer: Actor = {
    actor: "reviewer1",
    role: "maintainer",
    repo: "demo",
  };
  // Open v4 before migration so we can compare its reader on the same backup.
  const old = (legacy = new Original(dir));
  function read(s: Service) {
    try {
      const board = s.one("SELECT count(*) n FROM designs");
      for (const { ref } of s.all<{ ref: string }>(
        "SELECT ref FROM asset_blobs",
      ))
        assert.ok(existsSync(join(dir, ref)));
      const request = (input: unknown) =>
        JSON.stringify(s.call(reviewer, input));
      const descriptions = [{}, { full: true }, { focus: "pages" }].map(
        (opts) => request({ op: "describe", ...opts }),
      );
      const full = before.heads.map(({ id }) =>
        request({ op: "read", id, full: true }),
      );
      const history = before.rows.map(({ id, rev }) =>
        request({ op: "read", id, rev, full: true }),
      );
      return { board, full, history, descriptions };
    } finally {
      if (s !== old) s.db.close();
    }
  }
  const expected = read(old);
  assert.deepEqual(read(new Service(dir)), expected);
  const candidate = new Service(dir);
  assert.equal(state(candidate.db).version, 5);
  let claim: Record<string, unknown> | undefined;
  const agent: Actor = { actor: "codex", role: "agent", repo: "demo" };
  try {
    const existing = before.heads.find((h) => !h.chosen);
    if (existing) {
      const { id, rev } = existing;
      const variant = Object.keys(
        candidate.call(reviewer, { op: "read", id }).variants,
      )[0];
      const { task } = candidate.call(reviewer, {
        op: "approve",
        mode: "build",
        id,
        rev,
        variant,
      });
      claim = { task, id, rev, variant };
    }
  } finally {
    candidate.db.close();
  }
  if (claim) {
    const handoff = (s: Service) => {
      try {
        return s.call(agent, { op: "handoff", ...claim });
      } finally {
        if (s !== old) s.db.close();
      }
    };
    const data = handoff(new Service(dir));
    assert.equal(JSON.stringify(handoff(old)), JSON.stringify(data));
    const screens = data.variants[data.variant].screens;
    const screen = Object.keys(screens)[0];
    const key = screen + "/" + screens[screen].root;
    const writer = new Service(dir);
    try {
      writer.call(agent, {
        op: "record_build",
        ...claim,
        ref: "a".repeat(40),
        checks: ["Disposable compatibility fixture"],
        map: { [key]: { file: "index.html", anchor: "main" } },
      });
      const copy = state(writer.db);
      assert.equal(copy.receipts.length, before.receipts.length + 1);
      assert.deepEqual(copy.rows, before.rows);
      console.log(
        "Approval, claim, handoff and fixture receipt verified on the backup.",
      );
    } finally {
      writer.db.close();
    }
  }
  const result = read(new Service(dir));
  assert.deepEqual(read(old), result);
  assert.deepEqual(result.history, expected.history);
  assert.deepEqual(state(source), before);
  console.log(
    "v4 to v5 integrity, asset references, current and historical reads verified for",
    before.heads.length,
    "designs.",
    "Copy",
    dir,
  );
} finally {
  legacy?.db.close();
  source.close();
}
