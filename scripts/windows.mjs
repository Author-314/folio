import { build } from "esbuild";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
assert(
  process.platform === "win32" && process.arch === "x64",
  "Build on Windows x64",
);
const out = resolve(".local/release");
mkdirSync(out, { recursive: true });
const main = await build({
  entryPoints: ["src/server/main.ts"],
  alias: { "css-tree": createRequire(import.meta.url).resolve("css-tree") },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node26",
  external: ["sharp"],
  write: false,
  legalComments: "inline",
  banner: {
    js: 'import { createRequire as folioRequire } from "node:module";const require=folioRequire(import.meta.url);',
  },
});
const files = {
  "src/server/main.mjs": Buffer.from(main.outputFiles[0].contents).toString(
    "base64",
  ),
};
function add(path) {
  files[path.replaceAll("\\", "/")] = readFileSync(path).toString("base64");
}
for (const dir of [
  "dist",
  ...[
    "sharp",
    "semver",
    "detect-libc",
    "@img/colour",
    "@img/sharp-win32-x64",
  ].map((n) => "node_modules/" + n),
]) {
  for (const item of readdirSync(dir, { recursive: true, withFileTypes: true }))
    if (item.isFile()) add(join(item.parentPath, item.name));
}
for (const name of readdirSync("src/server"))
  if (name.endsWith(".sql")) add("src/server/" + name);
for (const name of ["LICENSE", "LICENSE.txt"])
  if (existsSync(join(resolve(process.execPath, ".."), name)))
    files["Node-LICENSE.txt"] = readFileSync(
      join(resolve(process.execPath, ".."), name),
    ).toString("base64");
const packed = join(out, "app.gz");
writeFileSync(packed, gzipSync(JSON.stringify(files), { level: 9 }));
const config = join(out, "sea.json"),
  exe = join(out, "Folio.exe");
writeFileSync(
  config,
  JSON.stringify({
    main: resolve("scripts/desktop.mjs"),
    mainFormat: "module",
    output: exe,
    disableExperimentalSEAWarning: true,
    assets: { app: packed },
  }),
);
execFileSync(process.execPath, ["--build-sea", config], { stdio: "inherit" });
const checksum = createHash("sha256").update(readFileSync(exe)).digest("hex");
writeFileSync(exe + ".sha256", checksum + "  Folio.exe\n");
console.log(exe, checksum);
