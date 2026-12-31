import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
export async function connect(dir: string, origin: string) {
  const home = resolve(dir, "cli-home");
  mkdirSync(home, { recursive: true });
  writeFileSync(
    join(home, "config.toml"),
    '[mcp_servers.folio]\nurl = "' +
      origin +
      '/mcp"\nbearer_token_env_var = "FOLIO_AGENT_TOKEN"\n',
  );
  const cli = spawn("codex", ["app-server", "--stdio"], {
    windowsHide: true,
    env: {
      ...process.env,
      CODEX_HOME: home,
      FOLIO_AGENT_TOKEN: readFileSync(join(dir, "agent.key"), "utf8"),
    },
  });
  const pending = new Map<
    number,
    { resolve: (data: any) => void; reject: (e: Error) => void }
  >();
  let counter = 0;
  cli.stderr.resume();
  cli.on("error", (e) => {
    for (const p of pending.values()) p.reject(e);
  });
  cli.on("exit", (code) => {
    for (const p of pending.values()) p.reject(Error("Codex exited " + code));
  });
  createInterface({ input: cli.stdout }).on("line", (line) => {
    const r = JSON.parse(line),
      p = pending.get(r.id);
    if (!p) return;
    pending.delete(r.id);
    if (r.error) p.reject(Error(r.error.message));
    else p.resolve(r.result);
  });
  function rpc(method: string, params: unknown): Promise<any> {
    const id = ++counter;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Codex timed out on " + method)),
        30000,
      );
      pending.set(id, {
        resolve: (v) => {
          clearTimeout(timeout);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timeout);
          reject(e);
        },
      });
      cli.stdin.write(JSON.stringify({ id, method, params }) + "\n");
    });
  }
  const close = () => {
    cli.stdin.end();
    cli.stdout.destroy();
    cli.stderr.destroy();
    cli.kill();
  };
  try {
    await rpc("initialize", {
      clientInfo: { name: "folio_check", title: "Folio", version: "1.0.0" },
      capabilities: { experimentalApi: true },
    });
    cli.stdin.write('{"method":"initialized"}\n');
    const { thread } = await rpc("thread/start", {
      ephemeral: true,
      cwd: process.cwd(),
      sandbox: "read-only",
      approvalPolicy: "never",
    });
    const threadId = thread.id;
    const { data } = await rpc("mcpServerStatus/list", {
      threadId,
      serverName: "folio",
    });
    const server = data.find((s: any) => s.name === "folio");
    assert.deepEqual(
      Object.keys(server?.tools ?? {}),
      ["design"],
      JSON.stringify([server?.runtimeStatus, server?.toolsError]),
    );
    console.log("Codex CLI discovered folio/design");
    async function call(args: any) {
      const r = await rpc("mcpServer/tool/call", {
        threadId,
        server: "folio",
        tool: "design",
        arguments: args,
      });
      if (r.isError) throw Error(r.content[0].text);
      return JSON.parse(r.content[0].text);
    }
    const description = await call({ op: "describe" });
    assert.equal(description.v, 2);
    console.log("describe returned Design v2 for " + description.repo);
    return { call, close };
  } catch (e) {
    close();
    throw e;
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const origin = "http://127.0.0.1:" + (process.env.PORT ?? 4317);
  // Fail before starting a Codex session if the local server is down.
  await fetch(origin + "/mcp", {
    method: "HEAD",
    redirect: "error",
    signal: AbortSignal.timeout(2000),
  }).catch(() => {
    throw Error(
      `Cannot reach Folio at ${origin}. Run npm start or check PORT.`,
    );
  });
  const client = await connect(process.env.FOLIO_DIR ?? ".local/demo", origin);
  try {
    console.log(await client.call({ op: "tasks" }));
  } finally {
    client.close();
  }
}
