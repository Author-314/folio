import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readSync,
  readdirSync,
  realpathSync,
  watch,
  type FSWatcher,
} from "node:fs";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { homedir } from "node:os";
import { action, outcome } from "./codex.ts";
import { sourceFile } from "./contract.ts";

export type ExternalEvent = { time: number; workspace: string; text: string };
export type ExternalFeed = {
  status: "watching" | "paused" | "unavailable";
  events: ExternalEvent[];
};
type Cursor = { offset: number; partial: Buffer; cwd: string; skip: boolean };
const limit = 1024 * 1024;
const filename = /^rollout-[\w-]+\.jsonl$/;
// The event envelope has changed across Codex versions. Only project known
// operational fields. Never forward session messages, arguments or raw output.
export function describeEvent(payload: any, cwd: string): string[] {
  switch (payload.type) {
    case "task_started":
      return ["Task started"];
    case "task_complete":
      return ["Task finished"];
    case "turn_aborted":
      return ["Task stopped"];
    case "item_completed":
    case "exec_command_end":
    case "patch_apply_end":
      break;
    default:
      return [];
  }
  const item = payload.item ?? payload;
  switch (item.type) {
    case "exec_command_end":
    case "CommandExecution": {
      const kind = action(
        Array.isArray(item.command)
          ? item.command.join(" ")
          : String(item.command),
      );
      return [
        kind +
          " " +
          outcome(
            kind,
            item.exit_code,
            item.status ?? "completed",
            String(item.aggregated_output ?? ""),
          ),
      ];
    }
    case "patch_apply_end":
    case "FileChange": {
      if (
        item.success === false ||
        (item.status && item.status !== "completed")
      )
        return ["Edit failed"];
      const paths = Array.isArray(item.changes)
        ? item.changes.map((c: any) => c.path)
        : Object.keys(item.changes ?? {});
      const files = paths
        .filter((path: unknown) => typeof path === "string")
        .map((path: string) =>
          (cwd && isAbsolute(path) ? relative(cwd, path) : path).replaceAll(
            "\\",
            "/",
          ),
        )
        .filter((path: string) => sourceFile.safeParse(path).success);
      return files.length
        ? files.slice(0, 20).map((path: string) => "Edited " + path)
        : ["File edit"];
    }
    case "McpToolCall":
      return [
        item.status === "completed"
          ? "Connected tool completed"
          : "Connected tool ended",
      ];
    case "ImageView":
      return ["Inspected image"];
    case "SubAgentActivity":
      return ["Subagent update"];
    case "AgentMessage":
      return item.phase === "commentary" ? ["Progress update"] : [];
    default:
      return [];
  }
}

export class ExternalCodex {
  feed: ExternalFeed = { status: "unavailable", events: [] };
  version = 0;
  private cursors = new Map<string, Cursor>();
  private watcher?: FSWatcher;
  private timer?: NodeJS.Timeout;
  private pausedAt = 0;
  private dirty = new Set<string>();
  constructor(
    private root = join(
      process.env.CODEX_HOME || join(homedir(), ".codex"),
      "sessions",
    ),
  ) {}
  start() {
    if (this.timer) return;
    if (this.feed.status === "paused") {
      this.feed.status = "unavailable";
      this.version++;
    }
    this.connect();
    let tick = 0;
    this.timer = setInterval(() => {
      if (!this.watcher) {
        if (++tick % 20 === 0) this.connect();
        return;
      }
      if (++tick % 20 === 0)
        for (const file of this.cursors.keys()) this.dirty.add(file);
      for (const file of this.dirty) {
        this.dirty.delete(file);
        this.read(file);
      }
    }, 250).unref();
  }
  pause() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.watcher?.close();
    this.watcher = undefined;
    this.cursors.clear();
    this.dirty.clear();
    this.pausedAt = Date.now();
    this.feed = { status: "paused", events: [] };
    this.version++;
  }
  private connect() {
    if (!existsSync(this.root)) return;
    try {
      this.root = realpathSync(this.root);
      this.watcher = watch(this.root, { recursive: true }, (_, name) => {
        if (name && filename.test(basename(name)))
          this.dirty.add(join(this.root, name));
      });
      this.watcher.on("error", () => {
        this.watcher?.close();
        this.watcher = undefined;
        this.feed.status = "unavailable";
        this.version++;
      });
      this.feed.status = "watching";
      this.version++;
      // Restore the current task on restart, without importing chat history.
      const since = Date.now() - 15 * 60_000;
      for (const entry of readdirSync(this.root, {
        recursive: true,
        withFileTypes: true,
      })) {
        if (!entry.isFile() || !filename.test(entry.name)) continue;
        const path = join(entry.parentPath, entry.name);
        if (lstatSync(path).mtimeMs >= since)
          this.read(path, this.pausedAt ? Date.now() : since);
      }
    } catch {
      this.watcher?.close();
      this.watcher = undefined;
      this.feed.status = "unavailable";
      this.version++;
    }
  }
  private read(file: string, since = 0) {
    let fd: number | undefined;
    try {
      const stat = lstatSync(file);
      if (!stat.isFile() || !realpathSync(file).startsWith(this.root + sep))
        return;
      let cursor = this.cursors.get(file);
      if (cursor && cursor.offset === stat.size) return;
      fd = openSync(file, "r");
      if (!cursor || stat.size < cursor.offset) {
        const head = Buffer.alloc(Math.min(stat.size, limit));
        readSync(fd, head, 0, head.length, 0);
        const end = head.indexOf(10);
        if (end < 0) return;
        const meta = JSON.parse(head.subarray(0, end).toString());
        // Parent threads report delegation. Approval reviewers also create
        // nested sessions and must not appear as independent coding tasks.
        if (
          meta.type !== "session_meta" ||
          meta.payload?.source?.subagent ||
          typeof meta.payload?.cwd !== "string"
        )
          return;
        const offset = Math.max(end + 1, stat.size - limit);
        cursor = {
          cwd: meta.payload.cwd,
          offset,
          partial: Buffer.alloc(0),
          skip: offset > end + 1,
        };
        if (this.cursors.size >= 64)
          this.cursors.delete(this.cursors.keys().next().value!);
        this.cursors.set(file, cursor);
      }
      const buf = Buffer.allocUnsafe(
        Math.min(stat.size - cursor.offset, limit),
      );
      const count = readSync(fd, buf, 0, buf.length, cursor.offset);
      cursor.offset += count;
      if (cursor.offset < stat.size)
        setImmediate(() => {
          if (this.timer) this.dirty.add(file);
        });
      const data = Buffer.concat([cursor.partial, buf.subarray(0, count)]);
      const workspace =
        (basename(cursor.cwd).slice(0, 55) || "Codex") +
        " · " +
        basename(file, ".jsonl").slice(-4);
      let start = 0,
        end;
      const batch: ExternalEvent[] = [];
      while ((end = data.indexOf(10, start)) !== -1) {
        const line = data.subarray(start, end);
        start = end + 1;
        if (cursor.skip) {
          cursor.skip = false;
          continue;
        }
        if (!line.subarray(0, 140).includes('"event_msg"')) continue;
        try {
          const event = JSON.parse(line.toString()),
            time = Date.parse(event.timestamp);
          if (
            event.type !== "event_msg" ||
            !Number.isFinite(time) ||
            time < since
          )
            continue;
          for (const text of describeEvent(event.payload, cursor.cwd))
            batch.push({ time, workspace, text });
        } catch {
          /* Ignore partial or unfamiliar event formats. */
        }
      }
      if (data.length - start > limit) cursor.skip = true;
      cursor.partial = cursor.skip
        ? Buffer.alloc(0)
        : Buffer.from(data.subarray(start));
      if (
        since &&
        ["Task finished", "Task stopped"].includes(batch.at(-1)?.text ?? "")
      )
        return;
      if (batch.length) {
        this.feed.events = [...batch.reverse(), ...this.feed.events]
          .sort((a, b) => b.time - a.time)
          .slice(0, 60);
        this.version++;
      }
    } catch {
      this.cursors.delete(file);
    } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
}
