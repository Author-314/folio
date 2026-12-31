import type { Run } from "./runner";
import type { Call } from "./meter";
export function median(values: number[]) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return (s[Math.floor(s.length / 2)] + s[Math.floor((s.length - 1) / 2)]) / 2;
}
export const sum = (values: number[]) => values.reduce((x, y) => x + y, 0);
export function total(calls: Call[]) {
  if (!calls.length || calls.some((c) => !c.usage)) return null;
  return sum(calls.map((c) => c.usage!.total));
}
export function cost(r: Run) {
  if (
    r.edit &&
    (r.route === "folio" || r.route === "alternate") &&
    r.pass &&
    r.receipt &&
    r.localEditMs !== undefined &&
    Number.isFinite(r.localEditMs) &&
    r.localEditMs >= 0 &&
    r.calls.length === 0
  )
    return 0;
  return total(r.calls);
}
export function savings(folio: number, direct: number) {
  return direct ? 100 * (1 - folio / direct) : null;
}
export function summarize(
  rows: Run[],
  count: number,
  candidate = "folio",
  reference = "direct",
) {
  const route = (name: string) => rows.filter((r) => r.route === name);
  const f = route(candidate),
    d = route(reference);
  const valid = f.filter((a) => {
    const b = d.find((x) => x.pair === a.pair);
    return (
      a.pass &&
      b?.pass &&
      a.order !== b.order &&
      a.starter === b.starter &&
      a.briefHash === b.briefHash &&
      a.id === b.id &&
      a.edit === b.edit &&
      cost(a) !== null &&
      cost(b) !== null &&
      JSON.stringify(a.checks) === JSON.stringify(b.checks)
    );
  });
  const direct = valid.map((a) => d.find((b) => a.pair === b.pair)!);
  const stats = (all: Run[], comparable: Run[]) => {
    const values = comparable.map((r) => cost(r)!);
    return {
      passed: all.filter((r) => r.pass).length,
      attempted: all.filter((r) => !r.blocked).length,
      blocked: all.filter((r) => r.blocked).length,
      expected: count,
      observed: sum(
        all.flatMap((r) => r.calls.map((c) => c.usage?.total ?? 0)),
      ),
      median: median(values),
      range: values.length ? [Math.min(...values), Math.max(...values)] : null,
      medianMs: median(comparable.map((r) => r.ms)),
    };
  };
  const folio = stats(f, valid),
    browser = stats(d, direct);
  const complete = [f, d].every(
    (group) =>
      group.length === count &&
      new Set(group.map((r) => r.pair)).size === count &&
      group.every((r) => r.blocked || cost(r) !== null),
  );
  const eligible =
    complete && valid.length >= 3 && folio.passed === browser.passed;
  const percent =
    folio.median !== null && browser.median !== null
      ? savings(folio.median, browser.median)
      : null;
  return {
    folio,
    direct: browser,
    comparable: valid.length,
    complete,
    eligible,
    percent,
    met: eligible && percent !== null && percent >= 25,
  };
}
