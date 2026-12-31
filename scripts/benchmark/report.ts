import assert from "node:assert/strict";
import { basename, join, resolve } from "node:path";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  readdirSync,
  mkdirSync,
  copyFileSync,
} from "node:fs";
import { git } from "../setup";
import type { Run } from "./runner";
import { sum, summarize, cost } from "./stats";

const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const stages = [
  "brief intake",
  "concept generation",
  "design editing",
  "approval and handoff",
  "implementation",
  "browser verification",
  "verification and fixes",
  "deployment",
];
const fmt = (n: number | null) => (n === null ? "—" : String(n));
const pct = (n: number | null) => (n === null ? "—" : n.toFixed(2) + "%");
export function publish(dir: string) {
  const root = resolve(dir),
    name = basename(root);
  assert(/^meter-(baseline|compact|selector|speed)-[A-Za-z0-9_-]+$/.test(name));
  const settings = read(join(root, "settings.json"));
  const out = resolve("evidence/benchmark", name);
  mkdirSync(out, { recursive: true });
  const rows: Run[] = [],
    details: string[] = [];
  const summary: Record<string, ReturnType<typeof summarize>> = {};
  for (const folder of readdirSync(root).filter((s) =>
    /^[a-z]+-\d+-(folio|direct|alternate|lean)$/.test(s),
  )) {
    const source = join(root, folder),
      dest = join(out, folder);
    mkdirSync(dest, { recursive: true });
    const bundle = join(dest, "source.bundle");
    if (!existsSync(bundle))
      git(join(source, "target"), "bundle", "create", bundle, "main", "HEAD");
    for (const mode of ["build", "edit"]) {
      const record = join(source, mode + ".json");
      if (!existsSync(record)) continue;
      const row: Run = read(record);
      rows.push(row);
      const links = [...new Set(row.artifacts)].map((f) => {
        assert(/^[a-z0-9-]+\.png$/.test(f));
        copyFileSync(join(source, f), join(dest, f));
        return (
          "[" + f.slice(mode.length + 1, -4) + "](" + folder + "/" + f + ")"
        );
      });
      details.push(
        "| " +
          folder +
          " " +
          mode +
          " | " +
          (row.order + 1) +
          " | " +
          (row.pass ? "Pass" : row.blocked ? "Blocked" : "Fail") +
          " | " +
          fmt(cost(row)) +
          " | " +
          (row.ms / 1000).toFixed(1) +
          " | " +
          row.calls.length +
          " | " +
          (row.receipt ?? "—") +
          " | [" +
          (row.ref?.slice(0, 8) ?? "starter") +
          "](" +
          folder +
          "/source.bundle) " +
          links.join(" ") +
          " |",
      );
    }
  }
  const text = [
    "# Folio token benchmark · " + settings.phase,
    "",
    settings.started +
      " · " +
      settings.model +
      " · " +
      settings.effort +
      " effort · " +
      settings.cli +
      " · Chromium " +
      settings.browser,
    "",
    "Model calls use fresh metered sessions. Exact local edits are recorded at zero only after approval, browser checks and a build receipt. The local URL expired after verification. Deployment, hosting charges and monetary savings are unmeasured. [Machine-readable stages, attempts and payloads](usage.json) include the exact commit of each verified fixture.",
    "",
    ...(settings.phase === "speed"
      ? [
          "Folio runs " +
            settings.branch +
            " (" +
            settings.commit +
            "). " +
            (settings.alternate
              ? "Alternate runs " +
                settings.alternate.branch +
                " (" +
                settings.alternate.commit +
                "). "
              : "") +
            "Direct retains the original CLI settings. Lean is a first-pair direct control with the same reduced CLI context as Folio.",
          "",
        ]
      : []),
    "## Matched results",
    "",
    "Medians and ranges include retries in passing pairs with identical briefs, starting trees and checks. Completion uses all scheduled pairs, including blocked edits. Savings compare medians. Negative savings mean Folio used more tokens. The 25% target requires at least three comparable pairs with complete metering and equal completion rates.",
    "",
    "| Brief | Pairs | Folio median [range] | Direct median [range] | Pass F / D | Savings | Target |",
    "|---|---:|---:|---:|---:|---:|---|",
  ];
  for (const id of new Set(rows.map((r) => r.id)))
    for (const edit of [false, true])
      for (const candidate of settings.alternate
        ? ["folio", "alternate"]
        : ["folio"])
        for (const reference of settings.phase === "speed"
          ? ["direct", "lean"]
          : ["direct"]) {
          const count = reference === "lean" ? 1 : settings.count;
          const key =
            id +
            " " +
            (edit ? "edit" : "build") +
            (settings.phase === "speed"
              ? " " + candidate + " vs " + reference
              : "");
          const s = (summary[key] = summarize(
            rows.filter(
              (r) => r.id === id && r.edit === edit && r.pair <= count,
            ),
            count,
            candidate,
            reference,
          ));
          const range = (a: typeof s.folio) =>
            a.range ? fmt(a.median) + " [" + a.range.join("–") + "]" : "—";
          text.push(
            "| " +
              key +
              " | " +
              s.comparable +
              " | " +
              range(s.folio) +
              " | " +
              range(s.direct) +
              " | " +
              s.folio.passed +
              "/" +
              count +
              " · " +
              s.direct.passed +
              "/" +
              count +
              " | " +
              pct(s.percent) +
              " | " +
              (!s.eligible ? "Insufficient data" : s.met ? "Met" : "Missed") +
              " |",
          );
        }
  const metering: Record<string, unknown> = {};
  text.push(
    "",
    "## Metered work across all attempts",
    "",
    "Input includes cached tokens. Output includes reasoning. A dash means unmeasured. Brief intake shares the generation or edit turn. Direct design and coding share the implementation turn. Deterministic approval, handoff, rendering and Playwright checks use zero model tokens. Time includes local orchestration and queueing.",
    "",
    "| Route | Stage | Calls | Input | Cached | Output | Reasoning | Total |",
    "|---|---|---:|---:|---:|---:|---:|---:|",
  );
  for (const route of new Set(rows.map((r) => r.route))) {
    const group = rows.filter((r) => r.route === route);
    for (const stage of stages) {
      const calls = group.flatMap((r) =>
        r.calls.filter((c) => c.stage === stage),
      );
      const metric = (
        key: "input" | "cached" | "output" | "reasoning" | "total",
      ) =>
        stage === "deployment" || calls.some((c) => c.usage?.[key] == null)
          ? null
          : sum(calls.map((c) => c.usage![key]!));
      const data = {
        input: metric("input"),
        cached: metric("cached"),
        output: metric("output"),
        reasoning: metric("reasoning"),
        total: metric("total"),
      };
      metering[route + " " + stage] = { calls: calls.length, ...data };
      text.push(
        "| " +
          route +
          " | " +
          stage +
          " | " +
          calls.length +
          " | " +
          Object.values(data).map(fmt).join(" | ") +
          " |",
      );
    }
  }
  text.push(
    "",
    "## Run ledger",
    "",
    "Order indicates which route ran first within each pair. Sources are isolated Git bundles. Use the commit in usage.json to inspect a particular revision. A blocked edit has no separate model session.",
    "",
    "| Case | Order | Result | Tokens | Seconds | Calls | Receipt | Sources and browser evidence |",
    "|---|---:|---|---:|---:|---:|---:|---|",
    ...details,
  );
  const failures = rows.flatMap((r) =>
    r.events
      .filter((e) => e.op.startsWith("failure:"))
      .map(
        (e) =>
          r.id +
          " " +
          r.pair +
          " " +
          r.route +
          " " +
          (r.edit ? "edit" : "build") +
          " · " +
          e.op.slice(9),
      ),
  );
  if (failures.length)
    text.push("", "## Attempt errors", "", ...failures.map((x) => "- " + x));
  writeFileSync(
    join(out, "usage.json"),
    JSON.stringify({ settings, summary, metering, rows }, null, 2) + "\n",
  );
  writeFileSync(join(out, "report.md"), text.join("\n") + "\n");
  console.log(
    out,
    text
      .filter(
        (x) => x.includes(" [") && x.includes(" | ") && !x.includes(".bundle"),
      )
      .join("\n"),
  );
}
for (const arg of process.argv.slice(2)) publish(arg);
