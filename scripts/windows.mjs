import { build } from "esbuild";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { resolve, join, basename } from "node:path";
import sharp from "sharp";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
assert(
  process.platform === "win32" && process.arch === "x64",
  "Build on Windows x64",
);
const out = resolve(".local/windows");
mkdirSync(out, { recursive: true });
const version = "1.0.4443.33",
  sdk = resolve(".local/webview2-" + version),
  zip = resolve(".local/webview2.zip");
if (!existsSync(zip)) {
  const response = await fetch(
    "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/" +
      version +
      "/microsoft.web.webview2." +
      version +
      ".nupkg",
  );
  assert(response.ok, "Could not download WebView2 SDK");
  writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
}
assert.equal(
  createHash("sha256").update(readFileSync(zip)).digest("hex"),
  "a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b",
);
execFileSync(
  "pwsh.exe",
  [
    "-NoProfile",
    "-Command",
    "Expand-Archive -Force -LiteralPath $env:SDKZIP -DestinationPath $env:SDKOUT -ErrorAction Stop",
  ],
  { env: { ...process.env, SDKZIP: zip, SDKOUT: sdk } },
);
const dist = join(out, "dist");
execFileSync(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "build",
    "--mode",
    "desktop",
    "--assetsInlineLimit",
    "0",
    "--outDir",
    dist,
  ],
  { stdio: "inherit" },
);
const index = join(dist, "index.html");
writeFileSync(
  index,
  readFileSync(index, "utf8").replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-src 'none'">`,
  ),
);
const main = await build({
  entryPoints: ["src/server/desktop.ts"],
  define: { "process.env.WHICHREV_DESKTOP": "true" },
  plugins: [
    {
      name: "exclude-samples",
      setup(b) {
        b.onLoad({ filter: /reports\.json$/ }, () => ({
          contents: "[]",
          loader: "json",
        }));
      },
    },
  ],
  alias: { "css-tree": createRequire(import.meta.url).resolve("css-tree") },
  bundle: true,
  minifySyntax: true,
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
for (const family of ["dm-sans", "manrope", "cormorant-garamond"])
  files[family + "-LICENSE.txt"] = readFileSync(
    "node_modules/@fontsource-variable/" + family + "/LICENSE",
  ).toString("base64");
function add(path) {
  files[path.replaceAll("\\", "/")] = readFileSync(
    path.startsWith("dist") ? join(out, path) : path,
  ).toString("base64");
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
  const root = dir === "dist" ? out : process.cwd();
  for (const item of readdirSync(join(root, dir), {
    recursive: true,
    withFileTypes: true,
  }))
    if (item.isFile())
      add(join(item.parentPath, item.name).slice(root.length + 1));
}
for (const name of readdirSync("src/server"))
  if (name.endsWith(".sql")) add("src/server/" + name);
for (const name of ["LICENSE", "LICENSE.txt"])
  if (existsSync(join(resolve(process.execPath, ".."), name)))
    files["Node-LICENSE.txt"] = readFileSync(
      join(resolve(process.execPath, ".."), name),
    ).toString("base64");
const packed = join(out, "app.gz");
for (const [name, data] of Object.entries(files)) {
  assert(
    !/(?:^|\/)(?:tests?|fixtures|evidence)\/|\.test\.|\.key$|\.sqlite$/i.test(
      name,
    ),
    name,
  );
  if (/\.[cm]?js$/.test(name))
    assert(
      !/Paste the key from|Run sample|Alpine membership CTA/.test(
        Buffer.from(data, "base64").toString(),
      ),
      name,
    );
}
writeFileSync(packed, gzipSync(JSON.stringify(files), { level: 9 }));
const config = join(out, "sea.json"),
  engine = join(out, "Whichrev.Engine.exe");
writeFileSync(
  config,
  JSON.stringify({
    main: resolve("scripts/desktop.mjs"),
    mainFormat: "module",
    output: engine,
    disableExperimentalSEAWarning: true,
    assets: { app: packed },
  }),
);
execFileSync(process.execPath, ["--build-sea", config], { stdio: "inherit" });
const png = await sharp("public/folio.svg").resize(256).png().toBuffer();
const header = Buffer.from(
  "00000100010000000000010020000000000016000000",
  "hex",
);
header.writeUInt32LE(png.length, 14);
const icon = join(out, "Whichrev.ico");
writeFileSync(icon, Buffer.concat([header, png]));
const refs = ["Core", "WinForms"].map((name) =>
  join(sdk, "lib/net462/Microsoft.Web.WebView2." + name + ".dll"),
);
const resources = [
  engine,
  ...refs,
  join(sdk, "runtimes/win-x64/native/WebView2Loader.dll"),
  join(sdk, "LICENSE.txt"),
  join(sdk, "NOTICE.txt"),
];
const release = resolve(".local/release/Whichrev"),
  exe = join(release, "Whichrev.exe");
mkdirSync(release, { recursive: true });
execFileSync(
  join(process.env.SystemRoot, "Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
  [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize+",
    "/out:" + exe,
    "/win32icon:" + icon,
    ...[
      "System.Web.Extensions.dll",
      "System.Windows.Forms.dll",
      "System.Drawing.dll",
      ...refs,
    ].map((ref) => "/r:" + ref),
    ...resources.map((file) => "/resource:" + file + "," + basename(file)),
    resolve("scripts/Whichrev.cs"),
  ],
  { stdio: "inherit" },
);
const checksum = createHash("sha256").update(readFileSync(exe)).digest("hex");
writeFileSync(join(out, "Whichrev.exe.sha256"), checksum + "  Whichrev.exe\n");
console.log(exe, checksum);
