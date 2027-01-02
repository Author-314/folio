import { expect, test } from "vitest";
import { blood } from "../src/shared/blood.ts";
import encoded from "../src/shared/compiled.ts";
import { projectPatch } from "../src/shared/flow.ts";
import { mergeEdits, patch, preview } from "../src/web/draft.ts";
import { type Design } from "../src/shared/design.ts";
import { preset } from "../src/web/motion.ts";

test("browser artifact cannot dispatch privileged operations", () => {
  const m = new WebAssembly.Module(Buffer.from(encoded, "base64"));
  const exports = WebAssembly.Module.exports(m).map((x) => x.name);
  expect(exports).toContain("folio_addScene");
  for (const op of [
    "design",
    "access",
    "auth",
    "session",
    "feedback",
    "finish",
    "login",
    "board",
  ]) {
    expect(exports).not.toContain("folio_" + op);
  }
});

test("a failed host call leaves the next request usable, with Unicode intact", () => {
  expect(() =>
    blood("changePage", [
      { variants: { a: { screens: {} } } },
      "a",
      "old",
      null,
      undefined,
    ]),
  ).toThrow("Choose another page");
  const name = "Jáva 水 🏔️";
  const brief = "A".repeat(70000);
  expect(projectPatch("p", name, brief).set["/project"]).toEqual({
    name,
    brief,
  });
  const first = preset("Rise");
  first.from.y = -300;
  expect(preset("Rise").from.y).toBe(32);
});

test("deletion, null, false, zero and empty text remain distinct across the ABI", () => {
  const base = {
    project: { brief: "Before", name: "Before" },
    tokens: { old: true, zero: 2, no: true },
  } as unknown as Design;
  const edits = mergeEdits(
    { "/project/brief": "" },
    {
      "/tokens/old": undefined,
      "/tokens/no": false,
      "/tokens/zero": 0,
      "/project/name": null,
    },
  );
  const p = patch(base, edits);
  expect(p.remove).toEqual(["/tokens/old"]);
  expect(p.set).toEqual({
    "/project/brief": "",
    "/tokens/no": false,
    "/tokens/zero": 0,
    "/project/name": null,
  });
  expect(preview(base, edits).tokens).toEqual({ no: false, zero: 0 });
});

test("motion scrub, orbit bounds, and reduced motion share the compiled preview policy", () => {
  const timeline = { ...preset("Zoom"), loop: true, delay: 250 };
  expect(blood("motion", [timeline, true, undefined]).options).toMatchObject({
    iterations: Infinity,
    delay: 250,
  });
  expect(blood("motion", [timeline, false, 0.5])).toMatchObject({
    options: { iterations: 1, delay: 0 },
    time: 300,
  });
  expect(blood("orbit", [0, 1.29, "ArrowUp", 0])).toEqual([0, 1.3]);
  expect(
    blood("sceneFrame", [5, 1, 900, true, true, false, false]),
  ).toMatchObject({ animate: false, dt: 0 });
  expect(
    blood("sceneFrame", [5, 1, 900, true, false, false, false]).dt,
  ).toBeCloseTo(0.035);
});
test("save waits for the patch revision and retains the approved target", () => {
  const design = {
    id: "project",
    rev: 7,
    builds: { a: { rev: 5 } },
    project: { name: "Old" },
  };
  const base = {
    design,
    task: { variant: "a", status: "claimed" },
    target: "showroom",
  };
  expect(blood("save", [base, {}, "a", true, "root", true])).toBeUndefined();
  const result = blood("save", [
    base,
    { "/project/name": "New" },
    "a",
    true,
    "root",
    false,
  ]);
  expect(result.confirm).toBe(true);
  expect(result.patch).toMatchObject({
    op: "patch",
    base: 7,
    set: { "/project/name": "New" },
  });
  expect(result.approval).toMatchObject({
    op: "approve",
    target: "showroom",
    mode: "sync",
  });
  expect(blood("refresh", [base, { rev: 8 }])).toBe(true);
  expect(blood("refresh", [base, { rev: 7, status: "claimed" }])).toBe(false);
  expect(blood("refresh", [base, { rev: 7, status: "completed" }])).toBe(true);
});
