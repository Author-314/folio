import { execFileSync, spawn } from "node:child_process";
import { existsSync, realpathSync, watch } from "node:fs";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { createInterface } from "node:readline";
import { ensure, sourceFile } from "./contract.ts";
import type { Actor } from "./db.ts";
import type { Service } from "./service.ts";
import { uid } from "../shared/flow.ts";

const system = join(process.env.SystemRoot || "C:/Windows", "System32");
function executable() {
  // Never resolve an executable relative to the selected checkout.
  const dirs = (process.env.PATH ?? "").split(";").filter((d) => isAbsolute(d));
  for (const dir of dirs) {
    const file = join(dir, "codex.exe");
    if (existsSync(file)) return file;
  }
  try {
    const dir = execFileSync(
      join(system, "WindowsPowerShell/v1.0/powershell.exe"),
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "(Get-AppxPackage OpenAI.Codex).InstallLocation",
      ],
      { windowsHide: true, encoding: "utf8", timeout: 8000 },
    ).trim();
    const file = join(dir, "app/resources/codex.exe");
    if (dir && existsSync(file)) return file;
  } catch {}
  ensure(
    false,
    "CODEX_MISSING",
    "Install Codex for Windows and sign in, then reopen Whichrev.",
  );
}

export function action(command: string) {
  if (
    /(?:^|\s)--test\b|\b(?:vitest|pytest|jest|(?:npm|pnpm|yarn|cargo|go|dotnet) (?:run )?test)\b/i.test(
      command,
    )
  )
    return "Tests";
  if (/\b(?:tsc|lint|build|check)\b/i.test(command)) return "Build or check";
  if (
    /\b(?:Get-Content|Get-ChildItem|Select-String|rg|cat|ls)\b/i.test(command)
  )
    return "File inspection";
  if (/\bgit (?:status|diff|log|show)\b/i.test(command))
    return "Git inspection";
  return "Command";
}
export function outcome(
  kind: string,
  exit: number | null,
  status: string,
  output: string,
) {
  if (exit !== 0 || status !== "completed") return "failed";
  if (kind !== "Tests") return "succeeded";
  // PowerShell can return zero for a pipeline whose test command failed.
  const log = output.replace(/\x1b\[[0-9;]*m/g, "");
  if (
    /(?:^|\s)(?:fail(?:ed|ures)?\s*[:=]?\s*[1-9]\d*\b|[1-9]\d* failed\b)|^not ok\b/im.test(
      log,
    )
  )
    return "failed";
  if (/\b(?:pass(?:ed)?\s*[:=]?\s*[1-9]\d*\b|[1-9]\d* passed\b)/i.test(log))
    return "passed";
  return "command exited 0";
}
function contains(root: string, file: string) {
  const path = relative(root, file);
  return !isAbsolute(path) && path !== ".." && !path.startsWith(".." + sep);
}
export class Codex {
  active?: { id: string; stop: () => void };
  summary?: { id: string; message: string; seq: number };
  constructor(private db: Service) {}

  start(actor: Actor, input: { id: string; folder: string; prompt: string }) {
    ensure(!this.active, "RUN_ACTIVE", "Stop the current Codex run first.");
    const { folder, prompt } = input;
    ensure(
      typeof input.id === "string" &&
        typeof prompt === "string" &&
        prompt.trim() &&
        prompt.length <= 12000,
      "BAD_REQUEST",
    );
    ensure(
      typeof folder === "string" &&
        /^[a-z]:[\\/]/i.test(folder) &&
        existsSync(folder),
      "INVALID_FOLDER",
      "Choose a local Git working folder.",
    );
    const cwd = realpathSync(folder);
    const data = realpathSync(this.db.dir);
    ensure(
      existsSync(join(cwd, ".git")) &&
        !contains(cwd, data) &&
        !contains(data, cwd) &&
        !contains(cwd, process.execPath),
      "INVALID_FOLDER",
      "Choose the root of a Git project outside the app data directory.",
    );
    const exe = executable();
    ensure(
      !this.db.one(
        "SELECT 1 FROM implementation_tasks WHERE repo=? AND status='claimed'",
        actor.repo,
      ),
      "RUN_ACTIVE",
      "An agent is already implementing a design. Wait for it to finish.",
    );
    const id = input.id || uid();
    if (!input.id)
      this.db.call(actor, {
        op: "patch",
        id,
        base: 0,
        set: { "/project": { name: basename(cwd).slice(0, 70), brief: "" } },
      });
    const project = this.db.one<{ rev: number }>(
      "SELECT rev FROM designs WHERE id=? AND repo=?",
      id,
      actor.repo,
    );
    ensure(project, "NOT_FOUND");
    const record = (status: string, detail = "") => {
      this.db.tx(() => {
        this.db.run(
          "INSERT INTO task_events(project,rev,actor,status,detail) VALUES(?,?,'codex',?,?)",
          id,
          project.rev,
          "codex_" + status,
          detail,
        );
        this.db.run(
          "DELETE FROM task_events WHERE rowid IN (SELECT rowid FROM task_events WHERE project=? AND status GLOB 'codex_*' ORDER BY rowid DESC LIMIT -1 OFFSET 40)",
          id,
        );
      });
    };
    const watcher = watch(cwd, { recursive: true });
    this.summary = { id, message: "", seq: 0 };
    const paths = new Set<string>();
    let stopped = false,
      completed = false,
      errors = false,
      failed = false,
      lost = false;
    let lastTest = "";
    function emit(status: string, detail?: string) {
      try {
        record(status, detail);
      } catch {
        lost = true;
      }
    }
    const change = (file: string) => {
      const path = (isAbsolute(file) ? relative(cwd, file) : file).replaceAll(
        "\\",
        "/",
      );
      if (
        /^(?:node_modules|dist|coverage|build|target)\//.test(path) ||
        !sourceFile.safeParse(path).success ||
        paths.has(path) ||
        paths.size >= 200
      )
        return;
      paths.add(path);
      emit("file", path);
    };
    watcher.on("change", (_, file) => {
      if (file) change(file.toString());
    });
    watcher.on("error", () => {
      lost = true;
    });
    const child = spawn(
      exe,
      [
        "exec",
        "--json",
        "--ephemeral",
        "--ignore-user-config",
        "--no-subagents",
        "--no-read-memories",
        "--web-search",
        "disabled",
        "--disable",
        "plugins",
        "--effort",
        "low",
        "--approve-for-me",
        "-",
      ],
      { cwd, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
    this.active = {
      id,
      stop: () => {
        if (stopped || !child.pid || child.exitCode !== null) return;
        stopped = true;
        watcher.close();
        emit("stopped");
        try {
          execFileSync(
            join(system, "taskkill.exe"),
            ["/PID", String(child.pid), "/T", "/F"],
            { windowsHide: true, stdio: "ignore", timeout: 5000 },
          );
        } catch {
          child.kill();
        }
      },
    };
    emit("started");
    child.on("error", () => {
      failed = true;
    });
    child.stdin.on("error", () => {
      failed = true;
    });
    child.stdin.end(prompt);
    // Discard raw commands, command output, model messages and tool arguments.
    createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const { type, item } = JSON.parse(line);
        if (type === "turn.completed") completed = true;
        if (type === "turn.failed" || type === "error") failed = true;
        if (stopped || (type !== "item.started" && type !== "item.completed"))
          return;
        const start = type === "item.started";
        if (
          !start &&
          item.type === "agent_message" &&
          ["commentary", "final_answer"].includes(item.phase) &&
          typeof item.text === "string"
        ) {
          this.summary = {
            id,
            message: item.text.slice(0, 4000),
            seq: (this.summary?.seq ?? 0) + 1,
          };
        }
        if (item.type === "command_execution") {
          const kind = action(String(item.command));
          const result = start
            ? "started"
            : outcome(
                kind,
                item.exit_code,
                item.status,
                String(item.aggregated_output),
              );
          if (kind === "Tests") lastTest = result;
          else if (result === "failed") errors = true;
          emit("action", kind + " " + result);
        }
        if (
          item.type === "file_change" &&
          !start &&
          item.status === "completed"
        )
          for (const edit of item.changes) change(edit.path);
      } catch {
        lost = true;
      }
    });
    child.once("close", (code) => {
      watcher.close();
      this.active = undefined;
      if (stopped) return;
      else if (code !== 0 || failed || !completed)
        emit(
          "failed",
          "Run failed. Check Codex sign-in and workspace permissions.",
        );
      else
        emit(
          "finished",
          lost
            ? "Activity incomplete"
            : lastTest === "failed"
              ? "Last tests failed"
              : errors
                ? "Review command failures"
                : lastTest === "passed"
                  ? "Last tests passed"
                  : paths.size
                    ? "Review changes"
                    : "No source edits observed",
        );
    });
    return { id };
  }
}
