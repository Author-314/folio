import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function start(port = 4320) {
  return createServer((req, res) => {
    const path = {
      "/": "index.html",
      "/signup": "signup.html",
      "/lake.png": "lake.png",
    }[req.url];
    if (typeof path !== "string") {
      res.writeHead(404).end();
      return;
    }
    res.setHeader(
      "Content-Type",
      path.endsWith("png") ? "image/png" : "text/html; charset=utf-8",
    );
    res.end(readFileSync(new URL(path, import.meta.url)));
  }).listen(port, "127.0.0.1");
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) start();
