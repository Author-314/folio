import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSea } from "node:sea";
import { randomUUID } from "node:crypto";
import { parse } from "smol-toml";
import { ensure } from "./contract.ts";

export function registration(dir: string) {
  const args = isSea()
    ? []
    : [
        "--import",
        import.meta.resolve("tsx"),
        fileURLToPath(new URL("./main.ts", import.meta.url)),
      ];
  return { command: process.execPath, args: [...args, "--mcp", resolve(dir)] };
}
export function configure(
  provider: string,
  dir: string,
  home = homedir(),
  codexHome = process.env.CODEX_HOME,
) {
  const files = {
    codex: join(codexHome || join(home, ".codex"), "config.toml"),
    gemini: join(home, ".gemini", "settings.json"),
    antigravity: join(home, ".gemini", "config", "mcp_config.json"),
    claude: join(home, ".claude.json"),
  };
  ensure(Object.hasOwn(files, provider), "BAD_REQUEST");
  const path = files[provider as keyof typeof files];
  const entry = registration(dir);
  const toml = provider === "codex";
  const config = toml
    ? "[mcp_servers.folio]\ncommand = " +
      JSON.stringify(entry.command) +
      "\nargs = " +
      JSON.stringify(entry.args)
    : JSON.stringify({ mcpServers: { folio: entry } }, null, 2);
  const exists = existsSync(path);
  if (exists)
    ensure(
      lstatSync(path).isFile(),
      "UNSAFE_CONFIG",
      "Expected a regular settings file.",
    );
  const original = exists ? readFileSync(path, "utf8") : "";
  const raw = original.replace(/^\uFEFF/, "");
  let next: string;
  try {
    const data = toml ? parse(raw) : JSON.parse(raw.trim() ? raw : "{}");
    const key = toml ? "mcp_servers" : "mcpServers";
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    const servers = Object.hasOwn(data, key) ? data[key] : {};
    if (!servers || typeof servers !== "object" || Array.isArray(servers))
      throw Error();
    if (Object.hasOwn(servers, "folio")) {
      const current = servers.folio;
      if (
        current?.command === entry.command &&
        JSON.stringify(current?.args) === JSON.stringify(entry.args) &&
        current?.disabled !== true &&
        current?.enabled !== false
      )
        return { path, changed: false };
      throw new Error("exists");
    }
    if (toml) {
      next = original + "\n" + config + "\n";
      parse(next.replace(/^\uFEFF/, ""));
    } else {
      data[key] = { ...servers, folio: entry };
      next = JSON.stringify(data, null, 2) + "\n";
    }
  } catch (e) {
    ensure(
      false,
      "CONFIG_CONFLICT",
      e instanceof Error && e.message === "exists"
        ? "A different folio entry already exists. Review it under Manual."
        : "Unsupported settings format. Use Manual. Your file is unchanged.",
    );
  }
  mkdirSync(dirname(path), { recursive: true });
  const suffix = ".folio-" + randomUUID();
  const tmp = path + suffix + ".tmp";
  const backup = exists ? path + suffix + ".bak" : undefined;
  writeFileSync(tmp, next, { mode: 0o600, flag: "wx" });
  try {
    if (backup) writeFileSync(backup, original, { mode: 0o600, flag: "wx" });
    ensure(
      exists ? readFileSync(path, "utf8") === original : !existsSync(path),
      "CONFIG_CHANGED",
      "Settings changed. Try again.",
    );
    renameSync(tmp, path);
  } finally {
    if (existsSync(tmp)) unlinkSync(tmp);
  }
  return { path, changed: true, backup };
}
