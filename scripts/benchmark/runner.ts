import assert from "node:assert/strict";
import { once } from "node:events";
import { resolve, join } from "node:path";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  mkdtempSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium, type Browser } from "playwright";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Service } from "../../src/server/service";
import { serve } from "../../src/server/http";
import { git, commit } from "../setup";
import { implement, updateSite } from "../showroom-writer";
import { brief, briefs, designPrompt, directPrompt, type Case } from "./briefs";
import { ask, hash, bytes, model, effort, type Call } from "./meter";
import { approve, verify } from "./checks";
import { build } from "vite";

const phase = process.argv[2] ?? "baseline",
  count = Number(process.argv[3] ?? 3);
assert(
  ["baseline", "compact", "selector"].includes(phase) &&
    Number.isSafeInteger(count) &&
    count > 0 &&
    count <= 10,
);
const preview = "http://127.0.0.1:4320/";
let pending = Promise.resolve();
function verifyNext(...args: Parameters<typeof verify>) {
  const result = pending.then(() => verify(...args));
  pending = result.catch(() => {});
  return result;
}
mkdirSync(".local", { recursive: true });
const resume = process.argv[4];
if (resume)
  assert(/^meter-(baseline|compact|selector)-[A-Za-z0-9_-]+$/.test(resume));
const root = resume
  ? resolve(".local", resume)
  : mkdtempSync(resolve(".local", "meter-" + phase + "-"));
const brave =
  process.env.BROWSER_PATH ??
  "C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe";
const browser = await chromium.launch({
  executablePath: existsSync(brave) ? brave : undefined,
});
const settings = {
  phase,
  model,
  effort,
  cli: execFileSync("codex", ["--version"], {
    encoding: "utf8",
    windowsHide: true,
  }).trim(),
  browser: browser.version(),
  commit: git(".", "rev-parse", "HEAD"),
  count,
  preview,
  started: new Date().toISOString(),
  deployment: "unmeasured",
  billing: "unmeasured",
};
const save = (path: string, value: unknown) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
if (resume) {
  const prev = JSON.parse(readFileSync(join(root, "settings.json"), "utf8"));
  assert.deepEqual({ ...prev, started: settings.started }, settings);
} else save(join(root, "settings.json"), settings);
console.log(root, settings);
type Event = { op: string; bytes: number; context: boolean; stage: string };
export type Run = {
  id: Case;
  pair: number;
  order: number;
  route: string;
  edit: boolean;
  briefHash: string;
  starter: string;
  pass: boolean;
  ms: number;
  actions: number;
  calls: Call[];
  events: Event[];
  checks: string[];
  artifacts: string[];
  ref?: string;
  receipt?: number;
  failure?: string;
  blocked?: boolean;
};
function problem(e: unknown) {
  return (e instanceof Error ? e.message : String(e))
    .split("\n")[0]
    .replace(/[a-f0-9]{64}/gi, "[digest]")
    .replaceAll(root, "[run]")
    .slice(0, 185);
}
async function run(
  id: Case,
  pair: number,
  order: number,
  route: string,
  browser: Browser,
  port: number,
) {
  const origin = "http://127.0.0.1:" + port;
  const folio = route === "folio";
  const dir = join(root, id + "-" + pair + "-" + route),
    target = join(dir, "target"),
    app = join(target, "showroom"),
    index = join(app, "index.html");
  if (existsSync(join(dir, "edit.json"))) return;
  assert(
    !existsSync(dir),
    "Never overwrite a partial run. Preserve it separately first.",
  );
  mkdirSync(target, { recursive: true });
  git(target, "init", "-b", "main");
  git(target, "config", "core.autocrlf", "false");
  writeFileSync(join(target, ".gitignore"), "dist/\nnode_modules/\n");
  commit(target, "Empty site starter", ".gitignore");
  const starter = git(target, "rev-parse", "HEAD^{tree}");
  const service = folio ? new Service(join(dir, "state")) : null;
  service?.provision();
  const server = service && serve(service, port);
  const client = new Client({ name: "folio-benchmark", version: "1" });
  let rev = 0,
    prior = 0,
    lastRef = "";
  try {
    if (server) {
      await once(server, "listening");
      const token = readFileSync(join(dir, "state/agent.key"), "utf8");
      await client.connect(
        new StreamableHTTPClientTransport(new URL(origin + "/mcp"), {
          requestInit: { headers: { Authorization: "Bearer " + token } },
        }),
      );
    }
    for (const edit of [false, true]) {
      const start = Date.now(),
        name = edit ? "edit" : "build",
        file = join(dir, name + ".json");
      const task = brief(id, edit);
      const row: Run = {
        id,
        pair,
        order,
        route,
        edit,
        briefHash: hash(task),
        starter,
        pass: false,
        ms: 0,
        actions: 0,
        calls: [],
        events: [],
        checks: [],
        artifacts: [],
      };
      const checkpoint = () => {
        row.ms = Date.now() - start;
        save(file, row);
      };
      const stage = edit
        ? "design editing"
        : folio
          ? "concept generation"
          : "implementation";
      const log = (op: string, value: string, context: boolean, part = stage) =>
        row.events.push({ op, bytes: bytes(value), context, stage: part });
      async function op(
        args: any,
        context = false,
        part = "approval and handoff",
      ) {
        const r = await client.callTool({ name: "design", arguments: args });
        const s = (r.content as any)[0].text,
          data = JSON.parse(s);
        log(
          args.op + (args.full ? ".full" : args.node ? ".node" : ""),
          s,
          context,
          part,
        );
        if (r.isError) throw Error(data.code + " " + data.message);
        return data;
      }
      console.log(id, pair, order, route, name);
      try {
        if (edit && !lastRef) {
          row.blocked = true;
          throw Error("initial build did not pass");
        }
        log("brief", task, true, "brief intake");
        let context = "",
          instructions = "";
        if (folio) {
          if (edit) {
            const query =
              phase === "selector"
                ? { variant: "a", screen: "home", node: "title" }
                : { full: true };
            context = JSON.stringify(
              await op({ op: "read", id, ...query }, true, stage),
            );
            instructions =
              "Return a JSON object mapping the single absolute Design JSON Pointer to its new text string. Path /variants/a/screens/home/nodes/title/text. No other keys.";
          } else {
            const contract = await op(
              phase === "baseline"
                ? { op: "describe", full: true }
                : { op: "describe", focus: "pages" },
              true,
              stage,
            );
            context = JSON.stringify(contract);
            instructions = designPrompt;
          }
        } else if (edit) {
          context = readFileSync(index, "utf8");
          log("read index.html", context, true);
          instructions =
            'Return JSON only {"old":"exact unique substring of index.html","new":"replacement"} for the smallest single change.';
        } else instructions = directPrompt;
        for (let attempt = 1; attempt <= 2; attempt++) {
          const answer = await ask(
            target,
            row.calls,
            attempt === 1 ? stage : "verification and fixes",
            task + "\n" + instructions,
            context,
            attempt,
          );
          checkpoint();
          try {
            if (folio) {
              const set = JSON.parse(answer);
              if (edit)
                assert.deepEqual(set, {
                  "/variants/a/screens/home/nodes/title/text": briefs[id].next,
                });
              else {
                assert.deepEqual(Object.keys(set).sort(), [
                  "/actions",
                  "/project",
                  "/timelines",
                  "/variants/a",
                ]);
                assert.deepEqual(set["/variants/a"].order, ["home", "detail"]);
                assert.equal(
                  set["/variants/a"].screens.home.nodes.title.text,
                  briefs[id].title,
                );
              }
              const result = await op(
                { op: "patch", id, base: rev, set },
                false,
                stage,
              );
              rev = result.rev;
              await approve(browser, dir, origin, row, rev);
              break;
            }
            if (edit) {
              const { old, new: value } = JSON.parse(answer);
              const html = readFileSync(index, "utf8");
              assert(
                typeof old === "string" &&
                  old.length &&
                  typeof value === "string" &&
                  html.split(old).length === 2,
                "Edit must match one substring",
              );
              writeFileSync(
                index,
                html.replace(old, () => value),
              );
            } else {
              mkdirSync(app, { recursive: true });
              writeFileSync(index, answer);
            }
            await verifyNext(browser, dir, app, row, preview);
            row.ref = commit(target, name + " " + id, "showroom/index.html");
            break;
          } catch (e) {
            const message = problem(e);
            log(
              "failure: " + message,
              message,
              attempt === 1,
              "verification and fixes",
            );
            if (attempt === 2 || (folio && rev > prior)) throw e;
            if (edit && !folio) writeFileSync(index, context);
            if (!edit) {
              context += "\nPrevious artifact:\n" + answer;
              log("retry artifact", answer, true);
            }
            context +=
              "\nCorrect this failure and return the complete requested response: " +
              message;
            log("resent instructions", task + instructions, true);
          }
        }
        if (folio) {
          const { tasks } = await op({ op: "tasks", id });
          assert.equal(tasks.length, 1);
          const pin = { task: tasks[0].task, id, rev, variant: "a" };
          const claim = () => op({ op: "handoff", ...pin });
          const h = await claim();
          assert.equal(h.rev, rev);
          let map;
          if (edit) {
            const { edits } = await op({
              op: "changes",
              id,
              task: pin.task,
              variant: "a",
              from: prior,
              to: rev,
            });
            assert.equal(edits.length, 1);
            assert.equal(edits[0].new, briefs[id].next);
            assert.equal(h.prior.ref, lastRef);
            row.ref = updateSite(target, h, edits[0]);
          } else {
            const out = await implement(join(dir, "state"), target, origin, h);
            row.ref = out.ref;
            map = out.map;
          }
          await build({ root: app, configFile: false, logLevel: "error" });
          await verifyNext(browser, dir, join(app, "dist"), row, preview);
          await claim();
          const receipt = await op({
            op: "record_build",
            ...pin,
            ref: row.ref,
            map,
            checks: row.checks,
            preview,
          });
          assert.equal(receipt.status, "completed");
          row.receipt = receipt.receipt;
          prior = rev;
        }
        assert.equal(git(target, "status", "--porcelain"), "");
        assert.equal(git(target, "rev-parse", "HEAD"), row.ref);
        lastRef = row.ref!;
        row.pass = true;
      } catch (e) {
        row.failure = problem(e);
        console.log(row.failure);
      } finally {
        checkpoint();
      }
      console.log(row.pass ? "PASS" : "FAIL", row.ms);
      if (row.calls.some((c) => !c.usage || !c.ok))
        throw Error(
          "Unmetered or failed model call. Stopping before further spend.",
        );
    }
  } finally {
    if (server) {
      await client.close();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
      service!.db.close();
    }
  }
}
try {
  const jobs = Array.from({ length: count }, (_, i) =>
    (Object.keys(briefs) as Case[]).map((id) => ({ id, i: i + 1 })),
  ).flat();
  let stopped = false;
  let port = 4390;
  const lanes = await Promise.allSettled(
    [0, 1].map(async () => {
      while (!stopped && jobs.length) {
        const { id, i } = jobs.shift()!;
        const routes = i % 2 ? ["folio", "direct"] : ["direct", "folio"];
        try {
          for (const [order, route] of routes.entries())
            await run(id, i, order, route, browser, port++);
        } catch (e) {
          stopped = true;
          throw e;
        }
      }
    }),
  );
  for (const l of lanes) if (l.status === "rejected") throw l.reason;
} finally {
  await browser.close();
}
