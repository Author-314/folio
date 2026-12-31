import { Service } from "./service.ts";
import { serve } from "./http.ts";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";
import { isSea } from "node:sea";
import { spawn } from "node:child_process";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { designServer } from "./mcp.ts";
import { configure, registration } from "./connect.ts";

const [mode, option] = process.argv.slice(2);
const dir = resolve(
  (mode === "--mcp" && option) ||
    process.env.FOLIO_DIR ||
    (isSea()
      ? join(process.env.LOCALAPPDATA || homedir(), "Folio", "data")
      : ".local/demo"),
);
const db = new Service(dir);
db.provision();
if (mode === "--mcp") {
  const actor = db.auth(readFileSync(join(dir, "agent.key"), "utf8").trim());
  const server = designServer(db, actor);
  server.onclose = () => db.db.close();
  void server.connect(new StdioServerTransport());
} else if (mode === "--connect") {
  console.log(
    option === "manual"
      ? JSON.stringify({ mcpServers: { folio: registration(dir) } }, null, 2)
      : configure(option, dir),
  );
  db.db.close();
} else {
  const port = Number(process.env.PORT ?? 4317);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid PORT");
  const server = serve(db, port).on("listening", () => {
    const url = "http://127.0.0.1:" + port + "/";
    console.log(
      "Folio running at",
      url,
      "\nSign in using",
      join(dir, "reviewer.key"),
      "\nKeep this window open. Press Ctrl+C to stop.",
    );
    if (isSea() && mode !== "--no-browser")
      spawn(
        join(process.env.SystemRoot!, "System32", "rundll32.exe"),
        ["url.dll,FileProtocolHandler", url],
        { windowsHide: true, stdio: "ignore" },
      ).unref();
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      server.close(() => {
        db.db.close();
        process.exit(0);
      });
      setTimeout(() => server.closeAllConnections(), 5000).unref();
    });
  }
}
