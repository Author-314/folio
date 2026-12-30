import { expect, test } from "vitest";
import { usage, type Call } from "../scripts/benchmark/meter";
import { median, summarize, total } from "../scripts/benchmark/stats";
import type { Run } from "../scripts/benchmark/runner";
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
