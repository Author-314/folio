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
import { ensure } from "./contract.ts";
export const hash = (secret: string | Buffer) =>
  createHash("sha256").update(secret).digest("hex");
export type Actor = {
  actor: string;
  role: "agent" | "maintainer" | "reviewer";
  repo: string;
};
export const sessionLifetime = 8 * 60 * 60 * 1000;
const migrations = ["001.sql", "002.sql", "003.sql", "004.sql"];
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
  provision(rotate = false) {
    this.tx(() => {
      this.run("INSERT OR IGNORE INTO repos VALUES('demo','Alpine / web')");
      for (const [actor, role] of [
        ["reviewer1", "maintainer"],
        ["codex", "agent"],
      ]) {
        if (
          !rotate &&
          this.one("SELECT actor FROM actors WHERE actor=?", actor)
        )
          continue;
        const key = secret();
        publish(
          join(this.dir, role === "agent" ? "agent.key" : "reviewer.key"),
          key,
        );
        this.run(
          "INSERT INTO actors(actor,role,secret) VALUES(?,?,?) ON CONFLICT(actor) DO UPDATE SET secret=excluded.secret,lastSeen=NULL",
          actor,
          role,
          hash(key),
        );
        this.run("INSERT OR IGNORE INTO repo_access VALUES(?,'demo')", actor);
      }
    });
  }
  access({ actor, role, repo }: Actor) {
    ensure(
      this.one(
        "SELECT 1 FROM actors JOIN repo_access USING(actor) WHERE actor=? AND repo=? AND role=?",
        actor,
        repo,
        role,
      ),
      "FORBIDDEN",
    );
  }
  login(key: unknown) {
    ensure(
      typeof key === "string" && /^[a-f0-9]{64}$/.test(key),
      "UNAUTHORIZED",
    );
    return this.tx(() => {
      const a = this.auth(key);
      ensure(a.role !== "agent", "UNAUTHORIZED");
      const token = secret(),
        now = Date.now();
      this.run("DELETE FROM reviewer_sessions WHERE expires<=?", now);
      this.run(
        "INSERT INTO reviewer_sessions VALUES(?,?,?,?)",
        hash(token),
        a.actor,
        a.repo,
        now + sessionLifetime,
      );
      return token;
    });
  }
  session(token: string): Actor {
    const actor = this.one<Actor>(
      `SELECT actor,role,repo FROM reviewer_sessions JOIN actors USING(actor)
      JOIN repo_access USING(actor,repo) WHERE digest=? AND expires>? AND role IN ('maintainer','reviewer')`,
      hash(token),
      Date.now(),
    );
    ensure(actor, "UNAUTHORIZED");
    return actor;
  }
  logout(token: string) {
    this.run("DELETE FROM reviewer_sessions WHERE digest=?", hash(token));
  }
  auth(secret: string): Actor {
    const a = this.one<Actor>(
      "SELECT actor,role,repo FROM actors JOIN repo_access USING(actor) WHERE secret=?",
      hash(secret),
    );
    ensure(a, "UNAUTHORIZED");
    return a;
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
    ensure(
      input.length > 0 && input.length <= 5 * 1024 * 1024,
      "INVALID_IMAGE",
    );
    const signature = input.toString("hex", 0, 8);
    ensure(
      signature === "89504e470d0a1a0a" ||
        signature.startsWith("ffd8ff") ||
        (signature.startsWith("52494646") &&
          input.toString("ascii", 8, 12) === "WEBP"),
      "INVALID_IMAGE",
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
    const name = hash(bytes) + "." + extension,
      ref = "/assets/" + name;
    const path = join(this.dir, "assets", name);
    if (
      !this.one("SELECT 1 FROM asset_blobs WHERE ref=? AND repo=?", ref, repo)
    )
      publish(path, bytes);
    this.run("INSERT OR IGNORE INTO asset_blobs VALUES(?,?)", repo, ref);
    return ref;
  }
}
