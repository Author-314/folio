// Single executable bootstrap. Native Sharp DLLs must be loaded from disk.
import { getAsset } from "node:sea";
import { gunzipSync } from "node:zlib";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  existsSync,
} from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { join, dirname } from "node:path";
import { createRequire } from "node:module";
const blob = Buffer.from(getAsset("app"));
const root = join(
  process.env.LOCALAPPDATA,
  "Whichrev",
  "runtime",
  createHash("sha256").update(blob).digest("hex").slice(0, 20),
);
for (const [name, b64] of Object.entries(JSON.parse(gunzipSync(blob)))) {
  const file = join(root, name),
    bytes = Buffer.from(b64, "base64");
  if (existsSync(file) && readFileSync(file).equals(bytes)) continue;
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + randomUUID();
  writeFileSync(temp, bytes, { flag: "wx" });
  renameSync(temp, file);
}
createRequire(import.meta.url)(join(root, "src/server/main.mjs"));
