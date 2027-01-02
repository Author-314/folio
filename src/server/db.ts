import { blood } from "./blood.ts";
import { isDeepStrictEqual } from "node:util";
import { geometry } from "../shared/glb.ts";
import {
  DatabaseSync,
  type SQLInputValue,
  type SQLOutputValue,
} from "node:sqlite";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import sharp from "sharp";
import { ensure, Fault } from "./contract.ts";
export const hash = (secret: string | Buffer) =>
  createHash("sha256").update(secret).digest("hex");
export type Actor = {
  actor: string;
  role: "agent" | "maintainer" | "reviewer";
  repo: string;
};
export const sessionLifetime = 8 * 60 * 60 * 1000;
const migrations = ["001.sql", "002.sql", "003.sql", "004.sql", "005.sql"];
const secret = () => randomBytes(32).toString("hex");

function publish(path: string, data: Buffer | string) {
  const temp = path + "." + secret() + ".tmp";
  try {
    writeFileSync(temp, data, { flag: "wx", mode: 0o600, flush: true });
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch {}
    throw error;
  }
}

export class Store {
  db: DatabaseSync;
  constructor(public dir: string) {
    mkdirSync(join(dir, "assets"), { recursive: true });
    this.db = new DatabaseSync(join(dir, "folio.sqlite"));
    this.db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL",
    );
    try {
      this.tx(() => {
        const { user_version: current } = this.one<{ user_version: number }>(
          "PRAGMA user_version",
        )!;
        ensure(
          current <= migrations.length,
          "UNSUPPORTED_DATABASE",
          "Upgrade Folio before opening this database.",
        );
        for (const file of migrations.slice(current)) {
          this.db.exec(readFileSync(new URL(file, import.meta.url), "utf8"));
        }
      });
    } catch (e) {
      this.db.close();
      throw e;
    }
  }
  one<T = Record<string, SQLOutputValue>>(
    sql: string,
    ...p: SQLInputValue[]
  ): T | undefined {
    return this.db.prepare(sql).get(...p) as T | undefined;
  }
  all<T = Record<string, SQLOutputValue>>(
    sql: string,
    ...p: SQLInputValue[]
  ): T[] {
    return this.db.prepare(sql).all(...p) as T[];
  }
  run(sql: string, ...p: SQLInputValue[]) {
    return this.db.prepare(sql).run(...p);
  }
  tx<T>(fn: () => T, mode: "read" | "write" = "write"): T {
    this.db.exec(mode === "read" ? "BEGIN" : "BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  provision(rotate = false, desktop = false) {
    this.tx(() =>
      blood<void>("provision", [rotate], {
        ...database(this),
        secret,
        hash,
        publish: (name: string, key: string) => {
          if (!desktop || name !== "reviewer.key")
            publish(join(this.dir, name), key);
        },
      }),
    );
  }
  access(actor: Actor) {
    blood<void>("access", [actor], database(this));
  }
  login(key: unknown) {
    return this.tx(() =>
      blood<string>("login", [key, Date.now(), sessionLifetime], {
        ...database(this),
        hash,
        secret,
      }),
    );
  }
  session(token: string) {
    return blood<Actor>("session", [token, Date.now()], {
      ...database(this),
      hash,
    });
  }
  logout(token: string) {
    blood<void>("logout", [token], { ...database(this), hash });
  }
  auth(key: string) {
    return blood<Actor>("auth", [key], { ...database(this), hash });
  }
  private instance = crypto.randomUUID();
  boardVersion(actor: Actor, id?: string) {
    // total_changes covers this connection, data_version covers stdio writers.
    const changes = this.one(
      "SELECT total_changes() local, data_version FROM pragma_data_version",
    );
    return hash(JSON.stringify([this.instance, actor, id, changes]));
  }
  board(actor: Actor, id?: string) {
    const board = blood("board", [actor], database(this));
    if (!id) return board;
    ensure(
      board.designs.some((d: { id: string }) => d.id === id),
      "NOT_FOUND",
    );
    board.events = this.all(
      `SELECT e.rowid seq, e.project, e.rev, e.task, e.status,
        strftime('%Y-%m-%dT%H:%M:%SZ',e.created) created,
        CASE WHEN e.status IN ('changed','testing','passed','failed') THEN e.detail
             WHEN e.status GLOB 'codex_*' THEN e.detail
             WHEN e.status='draft' THEN a.role END value
       FROM task_events e JOIN actors a USING(actor)
       JOIN designs d ON d.id=e.project
       LEFT JOIN implementation_tasks t ON t.task=e.task
       WHERE e.project=? AND d.repo=? AND (e.task IS NULL OR t.approval=d.currentApproval)
       ORDER BY e.rowid DESC LIMIT 40`,
      id,
      actor.repo,
    );
    return board;
  }
  model(repo: string, bytes: Buffer) {
    try {
      geometry(bytes);
    } catch {
      ensure(
        false,
        "INVALID_GLB",
        "Expected a self-contained, single-mesh GLB under 5 MiB.",
      );
    }
    return this.storeAsset(repo, bytes, "glb");
  }
  async image(repo: string, input: Buffer) {
    blood<void>(
      "image",
      [
        input.length,
        input.toString("hex", 0, 8),
        input.toString("ascii", 8, 12),
      ],
      database(this),
    );
    const file = sharp(input, {
      limitInputPixels: 16000000,
      failOn: "warning",
    });
    const meta = await file.metadata().catch(() => null);
    ensure(
      meta?.format && ["png", "jpeg", "webp"].includes(meta.format),
      "INVALID_IMAGE",
    );
    const png = await file
      .rotate()
      .png()
      .toBuffer()
      .catch(() => null);
    ensure(png, "INVALID_IMAGE");
    return this.storeAsset(repo, png, "png");
  }
  private storeAsset(repo: string, bytes: Buffer, extension: string) {
    return blood<string>("asset", [repo, bytes, extension], {
      ...database(this),
      hash,
      publish: (name: string, data: Buffer) =>
        publish(join(this.dir, "assets", name), data),
    });
  }
}
export function database(db: Store) {
  const sql =
    (method: "one" | "all" | "run") => (query: string, args: unknown[]) =>
      db[method](query, ...args.map((x: any) => x ?? null));
  return {
    one: sql("one"),
    all: sql("all"),
    run: sql("run"),
    equal: isDeepStrictEqual,
    fault: (code: string, msg?: string, info?: Record<string, unknown>) => {
      throw new Fault(code, msg, info);
    },
  };
}
