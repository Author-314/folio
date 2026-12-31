import { expect, test } from "vitest";
import { usage, type Call } from "../scripts/benchmark/meter";
import { exactEdit } from "../scripts/agent";
import { buildBrief } from "../scripts/implement";
import { planBatch } from "../src/server/batch";
import { cost, median, summarize, total } from "../scripts/benchmark/stats";
import type { Run } from "../scripts/benchmark/runner";
test("automatic batches stop at the first incompatible, active or oversized task", () => {
  const items = Array.from(
    { length: 5 },
    (_, i) =>
      ({
        task: "task" + i,
        id: "d" + i,
        repo: "repo",
        mode: "build",
        rev: 1,
        status: "queued",
        target: "root",
      }) as const,
  );
  const load = ({ id }: { id: string }) => id;
  expect(planBatch(items, load)?.items).toHaveLength(4);
  expect(planBatch(items, () => "duplicate")).toBeUndefined();
  expect(planBatch(items, (t) => t.id.repeat(4000))).toBeUndefined();
  expect(planBatch(items, (t) => t.id + "a".repeat(7997))?.items).toHaveLength(
    2,
  );
  for (const override of [
    { target: "showroom" },
    { repo: "other" },
    { mode: "sync" as const },
    { status: "blocked" as const },
  ])
    expect(
      planBatch([items[0], { ...items[1], ...override }, items[2]], load),
    ).toBeUndefined();
  expect(
    planBatch([...items, { ...items[0], status: "claimed" }], load),
  ).toBeUndefined();
});
test("batch reads only a build handoff brief, never a sync or an empty project", () => {
  const h = {
    mode: "build",
    id: "atlas",
    task: "t",
    rev: 1,
    project: { brief: "@@atlas.html: Make a trail map" },
    other: "not sent",
  };
  expect(buildBrief(h)).toBe(h.project.brief);
  for (const override of [
    { mode: "sync" },
    { task: null },
    { rev: 0 },
    { project: { brief: " " } },
  ])
    expect(() => buildBrief({ ...h, ...override })).toThrow();
});
function call(input = 60): Call {
  return {
    usage: usage({
      input_tokens: input,
      output_tokens: 15,
      reasoning_output_tokens: 8,
      cached_input_tokens: 35,
    }),
  } as Call;
}
function rows() {
  return [1, 2, 3].flatMap((pair) =>
    ["folio", "direct"].map(
      (route, i) =>
        ({
          id: "app",
          route,
          pair,
          order: (i + pair + 1) % 2,
          starter: "tree",
          briefHash: "brief",
          checks: ["pass"],
          pass: true,
          calls: [call(i === 0 ? 60 : 85)],
        }) as Run,
    ),
  );
}
test("cached input and reasoning remain subsets, retries are charged", () => {
  expect(total([call(), call()])).toBe(150);
  expect(usage({ input_tokens: 2, output_tokens: 4 })).toEqual({
    input: 2,
    output: 4,
    cached: null,
    reasoning: null,
    total: 6,
  });
  expect(
    usage({ input_tokens: 2, output_tokens: 4, cached_input_tokens: 3 }),
  ).toBeNull();
  expect(median([8, 2, 1, 4])).toBe(3);
});
test("a sustained saving needs three matched fully metered pairs", () => {
  const data = rows();
  expect(summarize(data, 3)).toMatchObject({
    eligible: true,
    percent: 25,
    met: true,
  });
  data[2].briefHash = "different";
  expect(summarize(data, 3)).toMatchObject({
    comparable: 2,
    eligible: false,
    met: false,
  });
  data[0].calls[0].usage = null;
  expect(summarize(data, 3).complete).toBe(false);
});
test("retain failed attempts in spend and completion, exclude from matched medians", () => {
  const data = rows();
  data[2].pass = false;
  data[2].calls.push(call());
  const report = summarize(data, 3);
  expect(report.folio).toMatchObject({ passed: 2, median: 75, observed: 300 });
  expect(report.eligible).toBe(false);
});

test("only explicit text changes on a matching revision bypass generation", () => {
  const edit = exactEdit(
    'Change the about caption "One" to "A \\"quote\\"".',
    "blue",
  )!;
  expect(edit.query).toEqual({
    variant: "blue",
    screen: "about",
    node: "caption",
  });
  const read = { rev: 3, value: { t: "text", text: "One" } };
  expect(edit.set(read, 3)).toEqual({
    "/variants/blue/screens/about/nodes/caption/text": 'A "quote"',
  });
  expect(() => edit.set(read, 2)).toThrow(/Revision/);
  expect(() =>
    edit.set({ ...read, value: { t: "link", text: "One" } }, 3),
  ).toThrow(/match/);
  expect(() =>
    edit.set({ ...read, value: { t: "text", text: "Two" } }, 3),
  ).toThrow(/match/);
  expect(
    exactEdit('Change about caption "One" to "Two". Also fix fonts.', "a"),
  ).toBeNull();
  expect(exactEdit('Change about caption "One" to "Two".', "a/b")).toBeNull();
});
test("only completed local edits with receipts count as zero", () => {
  const row = {
    ...rows()[0],
    calls: [],
    edit: true,
    localEditMs: 12,
    receipt: 1,
  };
  expect(cost(row)).toBe(0);
  expect(cost({ ...row, receipt: undefined })).toBeNull();
  expect(cost({ ...row, edit: false })).toBeNull();
  expect(cost({ ...row, route: "direct" })).toBeNull();
  expect(cost({ ...row, calls: [call()] })).toBe(75);
  expect(total([])).toBeNull();
});
