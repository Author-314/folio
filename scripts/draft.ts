import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { artifactArgs, exactEdit, formHints } from "./agent";
import { ask, type Call } from "./benchmark/meter";

// Read one brief from stdin. Only a new project can invoke a model.
// An existing project requires an explicit revision and an exact replacement.
const [id, variant, revision, ...rest] = process.argv.slice(2);
const validId = /^[a-z][a-z0-9_-]{0,63}$/;
assert(
  id &&
    validId.test(id) &&
    !rest.length &&
    (variant === undefined || validId.test(variant)),
  "Usage: npm run draft -- project [variant revision]",
);
const task = readFileSync(0, "utf8").trim();
assert(
  task.length > 0 && task.length <= 16000,
  "Supply a brief on stdin (1–16000 characters)",
);
const base = variant === undefined ? 0 : Number(revision);
const edit = variant === undefined ? null : exactEdit(task, variant);
if (variant !== undefined)
  assert(
    Number.isSafeInteger(base) && base > 0 && edit,
    'Specify a revision and an exact edit, e.g. Change home title "Before" to "After".',
  );
const port = Number(process.env.PORT ?? 4317);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const token = readFileSync(
  join(process.env.FOLIO_DIR ?? ".local/demo", "agent.key"),
  "utf8",
).trim();
const client = new Client({ name: "folio-draft", version: "1" });
async function design(args: Record<string, unknown>) {
  const result = await client.callTool({ name: "design", arguments: args });
  const value = JSON.parse((result.content as { text: string }[])[0].text);
  if (result.isError) throw Error(value.code + " " + value.message);
  return value;
}
try {
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL("http://127.0.0.1:" + port + "/mcp"),
      {
        requestInit: {
          redirect: "error",
          headers: { Authorization: "Bearer " + token },
        },
      },
    ),
  );
  const t = performance.now();
  let set: Record<string, unknown>;
  const calls: Call[] = [];
  if (edit) {
    const current = await design({ op: "read", id, ...edit.query });
    set = edit.set(current, base);
  } else {
    const contract = await design({ op: "describe", focus: "pages" });
    const answer = await ask(
      process.cwd(),
      calls,
      "draft",
      task,
      JSON.stringify({ ...contract, example: contract.example.set }),
      1,
      artifactArgs(),
      'Return only the JSON value of set for a Folio v2 design.patch. Do not wrap the answer in a patch or a set key. No tools, markdown, scripts, assets or external links. Follow the supplied example and contract. Use /project, /variants/a, and /actions or /timelines when needed. Use title for the home heading node. Use flat kebab-case CSS string values, simple units, no functions in spacing. Put base styles in style. Omit at unless breakpoints are required, then use only numeric pixel keys like at:{"768":{"font-size":"32px"}}. Use an input inside a form with action ID and submit caption in label. Reference actions by ID.' +
        (/\b(form|input|email)\b/i.test(task) ? formHints : ""),
    );
    assert(calls[0].usage, "Unmetered generation, draft unchanged");
    const draft = JSON.parse(answer);
    set = draft?.set ?? draft;
    assert(
      set?.["/project"] &&
        set["/variants/a"] &&
        Object.keys(set).every((k) =>
          ["/project", "/variants/a", "/actions", "/timelines"].includes(k),
        ),
      "Invalid draft keys",
    );
  }
  const result = await design({ op: "patch", id, base, set });
  console.log({
    id,
    rev: result.rev,
    tokens: calls[0]?.usage?.total ?? 0,
    ms: Math.round(performance.now() - t),
  });
} finally {
  await client.close();
}
