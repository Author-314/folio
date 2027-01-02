import { createInterface } from "node:readline";
import { join, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Service } from "./service.ts";
import { designServer } from "./mcp.ts";
import { Codex } from "./codex.ts";
import { ExternalCodex } from "./external.ts";
import { configure, registration } from "./connect.ts";
import { ensure, Fault } from "./contract.ts";
import { Feedback } from "./feedback.ts";

type Request = {
  id: number;
  path: string;
  method: string;
  version: string;
  body: string;
  contentType: string;
};
const send = (value: unknown) =>
  process.stdout.write(JSON.stringify(value) + "\n");

function desktop(db: Service) {
  const actor = {
    actor: "reviewer1",
    role: "maintainer",
    repo: "demo",
  } as const;
  db.access(actor);
  const feedback = new Feedback(db),
    codex = new Codex(db);
  db.db.exec(
    "CREATE TABLE IF NOT EXISTS desktop_preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL)",
  );
  const preference = (name: string) =>
    db.one<{ value: string }>(
      "SELECT value FROM desktop_preferences WHERE name=?",
      name,
    )?.value;
  const save = (name: string, value: string) =>
    db.run(
      "INSERT OR REPLACE INTO desktop_preferences VALUES(?,?)",
      name,
      value,
    );
  const external = new ExternalCodex();
  if (preference("external") === "off") external.pause();
  else external.start();
  async function dispatch(req: Request) {
    db.access(actor);
    if (req.method === "GET") {
      const session = /^\/api\/session(?:\/([a-z][a-z0-9_-]{0,63}))?$/.exec(
        req.path,
      );
      if (session) {
        const id = session[1],
          running = codex.active?.id;
        const summary = codex.summary?.id === id ? codex.summary : undefined;
        const version =
          db.boardVersion(actor, id) +
          ":" +
          (running ?? "") +
          ":" +
          (summary?.seq ?? 0);
        if (version === req.version) return;
        return {
          ...db.tx(() => db.board(actor, id), "read"),
          running,
          summary,
          figma: id ? preference("figma." + id) : undefined,
          frames: id
            ? Object.fromEntries(
                db
                  .all<{ frame: string; url: string }>(
                    "SELECT substr(name,length(?)+1) frame,value url FROM desktop_preferences WHERE name GLOB ?",
                    "frame." + id + ".",
                    "frame." + id + ".*",
                  )
                  .map((r) => [r.frame, r.url]),
              )
            : undefined,
          version,
        };
      }
      if (req.path === "/api/external") {
        const version = String(external.version);
        return req.version === version
          ? undefined
          : { ...external.feed, version };
      }
      if (req.path === "/api/agents") return registration(db.dir);
      const name = /^\/api\/assets\/([a-f0-9]{64}\.(?:png|glb))$/.exec(
        req.path,
      )?.[1];
      ensure(
        name &&
          db.one(
            "SELECT 1 FROM asset_blobs WHERE repo=? AND ref=?",
            actor.repo,
            "/assets/" + name,
          ),
        "NOT_FOUND",
      );
      return readFileSync(join(db.dir, "assets", name));
    }
    ensure(req.method === "POST", "BAD_REQUEST");
    const bytes = Buffer.from(req.body, "base64");
    ensure(bytes.length <= 5242880, "PAYLOAD_TOO_LARGE");
    if (req.path === "/api/images")
      return { ref: await db.image(actor.repo, bytes) };
    if (req.path === "/api/models") return { ref: db.model(actor.repo, bytes) };
    ensure(
      bytes.length <= 2097152 && req.contentType === "application/json",
      "BAD_REQUEST",
    );
    const data = JSON.parse(bytes.toString());
    switch (req.path) {
      case "/api/external":
        ensure(typeof data.enabled === "boolean", "BAD_REQUEST");
        save("external", data.enabled ? "on" : "off");
        if (data.enabled) external.start();
        else external.pause();
        return external.feed;
      case "/api/figma": {
        const { id, url, frame } = data;
        ensure(
          typeof id === "string" &&
            db.one(
              "SELECT 1 FROM designs WHERE id=? AND repo=?",
              id,
              actor.repo,
            ),
          "NOT_FOUND",
        );
        ensure(
          typeof url === "string" &&
            url.length <= 1024 &&
            (!url ||
              /^https:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\/[a-zA-Z0-9]+(?:[/?#][^\s\\]*)?$/.test(
                url,
              )),
          "INVALID_LINK",
          "Enter a Figma design, file or prototype link.",
        );
        ensure(
          !frame ||
            (typeof frame === "string" &&
              /^[a-z][a-z0-9_-]{0,63}\/[a-z][a-z0-9_-]{0,63}$/.test(frame)),
          "BAD_REQUEST",
        );
        save(frame ? "frame." + id + "." + frame : "figma." + id, url);
        return { url };
      }
      case "/api/design":
        return db.call(actor, data);
      case "/api/agents":
        return configure(data.provider, db.dir);
      case "/api/feedback":
        return feedback.call(actor, data);
      case "/api/checkout":
        return { folder: data.folder };
      case "/api/codex":
        return codex.start(actor, data);
      case "/api/stop":
        codex.active?.stop();
        return { ok: true };
      default:
        throw new Fault("NOT_FOUND");
    }
  }
  const input = createInterface({ input: process.stdin });
  input.on("line", async (line) => {
    const req: Request = JSON.parse(line);
    try {
      const value = await dispatch(req);
      const binary = Buffer.isBuffer(value);
      send({
        id: req.id,
        status: value === undefined ? 204 : 200,
        type: binary
          ? req.path.endsWith(".png")
            ? "image/png"
            : "model/gltf-binary"
          : "application/json",
        body: (binary
          ? value
          : Buffer.from(JSON.stringify(value) ?? "")
        ).toString("base64"),
      });
    } catch (error) {
      const fault =
        error instanceof Fault
          ? error
          : new Fault(
              "REQUEST_FAILED",
              "The request failed. Check the folder and try again.",
            );
      send({
        id: req.id,
        status: 400,
        type: "application/json",
        body: Buffer.from(JSON.stringify(fault.json())).toString("base64"),
      });
    }
  });
  input.once("close", () => {
    codex.active?.stop();
    process.exit(0);
  });
  send({ root: resolve(import.meta.dirname, "../../dist") });
}

try {
  const [mode, option] = process.argv.slice(2);
  const dir = resolve(
    (mode === "--mcp" && option) ||
      process.env.FOLIO_DIR ||
      join(process.env.LOCALAPPDATA!, "Whichrev", "data"),
  );
  const db = new Service(dir);
  if (mode === "--desktop") {
    db.provision(false, true);
    desktop(db);
  } else if (mode === "--mcp") {
    const agent = db.auth(readFileSync(join(dir, "agent.key"), "utf8").trim());
    ensure(agent.role === "agent", "FORBIDDEN");
    const server = designServer(db, agent);
    server.onclose = () => db.db.close();
    void server.connect(new StdioServerTransport());
  } else throw Error("Open Whichrev.exe.");
} catch {
  send({
    error:
      "Could not open the Whichrev workspace. Check disk space and file permissions.",
  });
  process.exitCode = 1;
}
