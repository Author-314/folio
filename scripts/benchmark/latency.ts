import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Service } from "../../src/server/service.ts";
import { serve } from "../../src/server/http.ts";
import { showroom } from "../../fixtures/showroom.ts";
import { git } from "../setup.ts";

mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(".local/latency-");
const service = new Service(dir);
service.provision();
const ref = "/assets/" + "a".repeat(64) + ".png";
service.run("INSERT INTO asset_blobs VALUES(?,?)", "demo", ref);
const port = Number(process.env.LATENCY_PORT ?? 4472);
const server = serve(service, port);
const client = new Client({ name: "folio-timing", version: "1" });
const samples: Record<string, number[]> = {};
async function measure(label: string, args: Record<string, unknown>) {
  const t = performance.now();
  const result = await client.callTool({ name: "design", arguments: args });
  const body = JSON.parse((result.content as { text: string }[])[0].text);
  (samples[label] ??= []).push(performance.now() - t);
  assert(!result.isError, body.code ?? "MCP request failed");
  return body;
}
try {
  await once(server, "listening");
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL("http://127.0.0.1:" + port + "/mcp"),
      {
        requestInit: {
          headers: {
            Authorization:
              "Bearer " + readFileSync(join(dir, "agent.key"), "utf8"),
          },
        },
      },
    ),
  );
  const initial = await measure("create", showroom(ref));
  let base = initial.rev;
  for (let i = 0; i < 51; i++) {
    await measure("describe", { op: "describe", focus: "pages" });
    await measure("read", { op: "read", id: "onda", full: true });
    const previous = await measure("select", {
      op: "read",
      id: "onda",
      variant: "day",
      screen: "home",
      node: "page",
    });
    assert.equal(previous.rev, base);
    const next = await measure("patch", {
      op: "patch",
      id: "onda",
      base,
      set: { "/project/name": "Lighting " + i },
    });
    assert.equal(next.rev, base + 1);
    base = next.rev;
  }
  const timings = Object.fromEntries(
    Object.entries(samples).map(([name, [first, ...rest]]) => {
      rest.sort((a, b) => a - b);
      const pct = (p: number) =>
        rest.length
          ? Number(rest[Math.ceil(rest.length * p) - 1].toFixed(2))
          : null;
      return [
        name,
        {
          first: Number(first.toFixed(2)),
          n: rest.length,
          p50: pct(0.5),
          p95: pct(0.95),
          max: pct(1),
        },
      ];
    }),
  );
  const report = {
    commit: git(".", "rev-parse", "HEAD"),
    dir,
    timings,
    samples,
  };
  writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2));
  console.log(dir, report.commit);
  console.table(timings);
} finally {
  await client.close();
  server.closeAllConnections();
  server.close();
  service.db.close();
}
