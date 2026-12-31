import { test, expect } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parse } from "smol-toml";
import { configure, registration } from "../src/server/connect";
const home = mkdtempSync(join(tmpdir(), "folio agent "));
test.each(["codex", "gemini", "claude", "antigravity"])(
  "safe registration for %s",
  (provider) => {
    const run = () => configure(provider, home, home, join(home, ".codex"));
    const { path } = run();
    const raw = () => readFileSync(path, "utf8");
    const data =
      provider === "codex"
        ? parse(raw()).mcp_servers
        : JSON.parse(raw()).mcpServers;
    expect(data).toEqual({ folio: registration(home) });
    expect(run().changed).toBe(false);
    const prior =
      provider === "codex"
        ? '[mcp_servers.elsewhere]\ncommand="other"'
        : '{"mcpServers":{"elsewhere":{"command":"other"}},"keep":true}';
    writeFileSync(path, prior);
    const change = run();
    expect(readFileSync(change.backup!, "utf8")).toBe(prior);
    expect(raw()).toContain("elsewhere");
    const conflict = raw().replace("--mcp", "--different");
    writeFileSync(path, conflict);
    expect(run).toThrow(/already exists/);
    expect(raw()).toBe(conflict);
    writeFileSync(path, "{malformed");
    expect(run).toThrow();
    expect(raw()).toBe("{malformed");
  },
);
test("only named clients", () =>
  expect(() => configure("../unknown", home, home)).toThrow());
