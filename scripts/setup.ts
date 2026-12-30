import { lampPoster, showroom } from "../fixtures/showroom.ts";
import { execFileSync } from "node:child_process";
import { existsSync, cpSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { Service } from "../src/server/service.ts";
import { concepts } from "../fixtures/concepts.ts";
import { poster } from "../fixtures/art.ts";
export function git(cwd: string, ...args: string[]) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
  }).trim();
}
export function commit(cwd: string, message: string, ...paths: string[]) {
  git(cwd, "add", "--", ...paths);
  git(
    cwd,
    "-c",
    "user.name=Folio Demo",
    "-c",
    "user.email=demo@localhost",
    "commit",
    "-m",
    message,
    "--",
    ...paths,
  );
  return git(cwd, "rev-parse", "HEAD");
}
export async function setup(dir: string, seed = true) {
  const s = new Service(dir);
  s.provision(process.argv.includes("--rotate"));
  const target = resolve(dir, "target");
  if (!existsSync(target)) {
    cpSync("fixtures/target", target, { recursive: true });
    git(target, "init", "-b", "main");
    git(target, "config", "core.autocrlf", "false");
    commit(target, "Baseline with signup", ".");
  }
  const patch = concepts(await s.image("demo", await poster()));
  writeFileSync(join(dir, "concepts.json"), JSON.stringify(patch, null, 2));
  if (seed && !s.one("SELECT id FROM designs WHERE id='alpine'"))
    s.call({ actor: "codex", role: "agent", repo: "demo" }, patch);
  const demo = showroom(await s.image("demo", await lampPoster()));
  writeFileSync(join(dir, "showroom.json"), JSON.stringify(demo, null, 2));
  if (seed && !s.one("SELECT id FROM designs WHERE id='onda'"))
    s.call({ actor: "codex", role: "agent", repo: "demo" }, demo);
  s.db.close();
  return { target, patch, demo };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.env.FOLIO_DIR ?? ".local/demo";
  await setup(dir, !process.argv.includes("--empty"));
  console.log(
    'Demo ready. Copy the reviewer key with Get-Content -Raw "' +
      join(dir, "reviewer.key") +
      '" | Set-Clipboard',
  );
}
