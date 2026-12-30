import assert from "node:assert/strict";
import { readFileSync, realpathSync, writeFileSync, lstatSync } from "node:fs";
import { resolve, join } from "node:path";
import { commit, git } from "./setup.ts";
import type { Design, Locations } from "../src/shared/design.ts";
type Handoff = Design & {
  task: string;
  variant: string;
  prior?: Design["builds"][string];
};
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function checkout(target: string, file: string) {
  assert.equal(realpathSync(target), resolve(target));
  assert.equal(
    realpathSync(git(target, "rev-parse", "--show-toplevel")),
    realpathSync(target),
  );
  assert(
    ["index.html", "lake.png", "signup.html", "server.mjs"].includes(file),
  );
  const path = join(target, file);
  if (lstatSync(path, { throwIfNoEntry: false })) {
    assert.equal(realpathSync(path), path);
    assert.equal(lstatSync(path).nlink, 1);
  }
  return path;
}
// The deterministic writer only implements the supplied Alpine fixture.
export async function initial(
  dir: string,
  target: string,
  origin: string,
  h: Handoff,
) {
  const screen = h.variants[h.variant].screens.home;
  assert.equal(screen.route, "/");
  assert.equal(git(target, "status", "--porcelain"), "");
  const ref = h.assets.alps;
  assert.match(ref, /^\/assets\/[a-f0-9]{64}\.png$/);
  const response = await fetch(origin + ref, {
    headers: {
      Authorization: "Bearer " + readFileSync(join(dir, "agent.key"), "utf8"),
    },
    redirect: "error",
  });
  assert(response.ok);
  writeFileSync(
    checkout(target, "lake.png"),
    Buffer.from(await response.arrayBuffer()),
    { flag: "wx" },
  );
  const map: Locations = {};
  const css = ["*{box-sizing:border-box}body{margin:0}"];
  function render(key: string): string {
    const n = screen.nodes[key];
    const anchor = key === "cta" ? "HeroCTA" : key;
    map["home/" + key] = { file: "index.html", anchor };
    const rules = (s: NonNullable<typeof n.style>) =>
      "#" +
      anchor +
      "{" +
      Object.entries(s)
        .map(
          ([k, v]) => k + ":" + (typeof v === "string" ? v : h.tokens[v.token]),
        )
        .join(";") +
      "}";
    css.push(
      rules({
        ...(n.t === "stack"
          ? { display: "flex", "flex-direction": "column" }
          : n.t === "grid"
            ? { display: "grid" }
            : {}),
        ...n.style,
      }),
    );
    for (const [min, style] of Object.entries(n.at ?? {}))
      css.push("@media(min-width:" + min + "px){" + rules(style) + "}");
    const attr = ' id="' + anchor + '"';
    if (n.t === "image")
      return "<img" + attr + ' src="/lake.png" alt="' + escape(n.alt!) + '">';
    if (n.t === "link")
      return (
        "<a" +
        attr +
        ' href="' +
        escape(n.to!) +
        '">' +
        escape(n.text!) +
        "</a>"
      );
    assert(["stack", "grid", "text"].includes(n.t));
    return (
      "<div" +
      attr +
      ">" +
      (n.children
        ? "\n" + n.children.map(render).join("\n") + "\n"
        : escape(n.text!)) +
      "</div>"
    );
  }
  const body = render(screen.root);
  writeFileSync(
    checkout(target, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Alpine</title><style>\n' +
      css.join("\n") +
      "\n</style>\n" +
      body +
      "\n</html>\n",
  );
  return {
    map,
    ref: commit(
      target,
      "Implement approved Alpine homepage",
      "index.html",
      "lake.png",
    ),
  };
}
export function sync(target: string, h: Handoff, edit: any) {
  const { file, anchor } = edit.source;
  assert.equal(anchor, "HeroCTA");
  assert.equal(file, "index.html");
  const path = checkout(target, file);
  assert.match(h.prior!.ref, /^[0-9a-f]{40}$/);
  if (git(target, "diff", h.prior!.ref, "--", file)) return null;
  const before = readFileSync(path, "utf8");
  const line = (text: string) =>
    '<a id="HeroCTA" href="/signup">' + escape(text) + "</a>";
  assert(before.includes(line(edit.old)));
  writeFileSync(
    path,
    before.replace(line(edit.old), () => line(edit.new)),
  );
  return commit(target, "Sync approved membership CTA", file);
}
