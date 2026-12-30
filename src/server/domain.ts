import { Ajv2020 } from "ajv/dist/2020.js";
import formats from "ajv-formats";
import { lexer, parse } from "css-tree";
import { isDeepStrictEqual as equal } from "node:util";
import schema from "../../design.schema.json" with { type: "json" };
import {
  assign,
  maps,
  pointer,
  properties,
  type Design,
  type Graph,
  type Locations,
} from "../shared/design.ts";
import { ensure, type Operation } from "./contract.ts";
const ajv = new Ajv2020({ strict: false, ownProperties: true });
formats(ajv);
export const valid = ajv.compile<Design>(schema);
export function canonical(d: Design) {
  ensure(valid(d), "INVALID_DESIGN", ajv.errorsText(valid.errors));
}
export function safeUrl(raw: string, route = false) {
  ensure(
    /^(?:\/(?!\/)|https:\/\/)/.test(raw) && !/[\\\s\u0000-\u001f%]/.test(raw),
    "UNSAFE_URL",
    raw,
  );
  const url = URL.parse(raw, "http://internal");
  ensure(
    url &&
      !url.username &&
      !url.password &&
      (raw.startsWith("/")
        ? url.origin === "http://internal" &&
          raw === url.pathname + url.search + url.hash
        : url.origin === "https://example.com"),
    "UNSAFE_URL",
    raw,
  );
  if (route)
    ensure(
      /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(raw),
      "INVALID_ROUTE",
      raw,
    );
}
const fields: Record<string, string[]> = {
  box: ["children"],
  stack: ["children"],
  grid: ["children"],
  form: ["children", "action"],
  text: ["text"],
  link: ["text", "to"],
  image: ["asset", "alt"],
  input: ["label", "name"],
  instance: ["component"],
  button: ["action", "text"],
};
function style(k: string, v: string) {
  ensure(
    properties.includes(k) &&
      v.length <= 256 &&
      !/[;{}\\@!/*]|(?:url|var|env|attr|image|expression)\s*\(/i.test(v),
    "UNSAFE_STYLE",
    k,
  );
  let ok = false;
  try {
    ok = !lexer.matchProperty(k, parse(v, { context: "value" })).error;
  } catch {}
  ensure(ok, "UNSAFE_STYLE", k + " = " + v);
}
export function validate(d: Design, registered: (asset: string) => boolean) {
  canonical(d);
  ensure(
    Buffer.byteLength(JSON.stringify(d)) <= 4 * 1024 * 1024,
    "DESIGN_TOO_LARGE",
  );
  for (const ref of Object.values(d.assets ?? {}))
    ensure(registered(ref), "UNKNOWN_ASSET", ref);
  let count = 0;
  function tree(graph: Graph, chain: string[], insideForm = false) {
    const seen = new Set<string>();
    function walk(id: string, depth: number, form: boolean) {
      const n = graph.nodes[id];
      ensure(
        Object.hasOwn(graph.nodes, id) &&
          !seen.has(id) &&
          depth < 100 &&
          ++count < 20000,
        "INVALID_GRAPH",
        id,
      );
      seen.add(id);
      for (const k of Object.keys(n))
        ensure(
          ["t", "style", "at", ...fields[n.t]].includes(k),
          "INVALID_FIELD",
          id + "." + k,
        );
      if (n.t === "form") ensure(!form, "INVALID_GRAPH", "Nested form");
      if (n.to) safeUrl(n.to);
      if (n.action)
        ensure(Object.hasOwn(d.actions ?? {}, n.action), "UNKNOWN_ACTION", id);
      if (n.asset)
        ensure(Object.hasOwn(d.assets ?? {}, n.asset), "UNKNOWN_ASSET", id);
      for (const s of [n.style, ...Object.values(n.at ?? {})])
        for (const [k, v] of Object.entries(s ?? {})) {
          if (typeof v !== "string")
            ensure(Object.hasOwn(d.tokens ?? {}, v.token), "UNKNOWN_TOKEN", id);
          style(k, typeof v === "string" ? v : String(d.tokens[v.token]));
        }
      if (n.component) {
        ensure(
          chain.length < 32 &&
            !chain.includes(n.component) &&
            Object.hasOwn(d.components ?? {}, n.component),
          "INVALID_COMPONENT",
          id,
        );
        tree(d.components[n.component], [...chain, n.component], form);
      }
      for (const child of n.children ?? [])
        walk(child, depth + 1, form || n.t === "form");
    }
    walk(graph.root, 0, insideForm);
    ensure(
      seen.size === Object.keys(graph.nodes).length,
      "INVALID_GRAPH",
      "Unreachable nodes",
    );
  }
  for (const [key, g] of Object.entries(d.components ?? {})) tree(g, [key]);
  for (const v of Object.values(d.variants)) {
    const routes = new Set<string>();
    for (const screen of Object.values(v.screens)) {
      safeUrl(screen.route, true);
      ensure(!routes.has(screen.route), "DUPLICATE_ROUTE", screen.route);
      routes.add(screen.route);
      tree(screen, []);
    }
  }
}
export function mapping(d: Design, v: string, map?: Locations) {
  ensure(map && Object.keys(map).length, "INVALID_MAP", "Supply a source map");
  for (const [key, { file }] of Object.entries(map)) {
    const [screen, node] = key.split("/");
    ensure(
      key === screen + "/" + node &&
        !!node &&
        Object.hasOwn(d.variants[v].screens[screen]?.nodes ?? {}, node) &&
        file
          .split("/")
          .every(
            (p) =>
              /^[a-zA-Z0-9_.@() \[\]-]+$/.test(p) &&
              !/[ .]$/.test(p) &&
              !/^(\.git|nul|aux|con|prn|com\d|lpt\d)(\.|$)/i.test(p),
          ),
      "INVALID_MAP",
      key,
    );
  }
  return map;
}
export type Edit = { path: string; old?: unknown; new?: unknown };
export function apply(d: Design, o: Extract<Operation, { op: "patch" }>) {
  const paths = [...Object.keys(o.set), ...(o.remove ?? [])];
  ensure(paths.length <= 5000, "PATCH_TOO_LARGE");
  const unique = new Set(paths);
  ensure(unique.size === paths.length, "INVALID_POINTER");
  const edits: Edit[] = [];
  for (const p of paths) {
    const parts = p.split("/").slice(1);
    ensure(
      p.length <= 1024 &&
        parts.length <= 16 &&
        p.startsWith("/") &&
        maps.some((m) => m === parts[0]) &&
        parts.every(
          (k) =>
            /^[a-z0-9_-]+$/.test(k) &&
            !(k in Object.prototype) &&
            k !== "prototype",
        ) &&
        !parts
          .slice(1)
          .some((_, i) => unique.has("/" + parts.slice(0, i + 1).join("/"))),
      "INVALID_POINTER",
      p,
    );
    let parent: any = d;
    for (const k of parts.slice(0, -1)) {
      ensure(
        parent &&
          typeof parent === "object" &&
          !Array.isArray(parent) &&
          Object.hasOwn(parent, k),
        "INVALID_POINTER",
        p,
      );
      parent = parent[k];
    }
    ensure(
      parent && typeof parent === "object" && !Array.isArray(parent),
      "INVALID_POINTER",
      p,
    );
    const old = pointer(d, p),
      value = o.set[p];
    ensure(old !== undefined || value !== undefined, "INVALID_POINTER", p);
    if (equal(old, value)) continue;
    edits.push({
      path: p,
      ...(old !== undefined ? { old } : {}),
      ...(value !== undefined ? { new: value } : {}),
    });
    assign(d, p, value);
  }
  return edits;
}
export function project(d: Design, v: string) {
  const selected = d.variants[v];
  const data = {
    variants: { [v]: selected },
    components: {},
    tokens: {},
    assets: {},
    actions: {},
  };
  const uses = new Map<string, Set<string>>();
  function visit(g: Graph, screen: string, instance?: string) {
    for (const [id, n] of Object.entries(g.nodes)) {
      const anchor = instance ?? screen + "/" + id;
      function add(
        group: "components" | "tokens" | "assets" | "actions",
        key: string,
      ) {
        const path = "/" + group + "/" + key;
        assign(data, path, d[group][key]);
        if (!uses.has(path)) uses.set(path, new Set());
        uses.get(path)!.add(anchor);
      }
      if (n.asset) add("assets", n.asset);
      if (n.action) add("actions", n.action);
      for (const s of [n.style, ...Object.values(n.at ?? {})])
        for (const value of Object.values(s ?? {}))
          if (typeof value === "object") add("tokens", value.token);
      if (n.component) {
        add("components", n.component);
        visit(d.components[n.component], screen, anchor);
      }
    }
  }
  for (const [screen, g] of Object.entries(selected.screens)) visit(g, screen);
  return { data, uses };
}
export function delta(
  old: Design,
  next: Design,
  v: string,
  map: Locations,
  audit: (Edit & { actor: string })[],
) {
  const a = project(old, v),
    b = project(next, v);
  const edits: Edit[] = [];
  function diff(path: string, x: any, y: any) {
    if (equal(x, y)) return;
    if (
      x &&
      y &&
      typeof x === "object" &&
      typeof y === "object" &&
      !Array.isArray(x) &&
      !Array.isArray(y)
    ) {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)]))
        diff(path + "/" + k, x[k], y[k]);
    } else
      edits.push({
        path,
        ...(x !== undefined ? { old: x } : {}),
        ...(y !== undefined ? { new: y } : {}),
      });
  }
  diff("", a.data, b.data);
  return edits.map((e) => {
    const [, group, key, , screen, , node] = e.path.split("/"),
      dep = "/" + group + "/" + key;
    const instances = [
      ...new Set([...(a.uses.get(dep) ?? []), ...(b.uses.get(dep) ?? [])]),
    ];
    const affected =
      group === "variants" && node ? [screen + "/" + node] : instances;
    const matches = (p: string, q: string) =>
      p === q || p.startsWith(q + "/") || q.startsWith(p + "/");
    let events = audit.filter((r) => matches(e.path, r.path));
    if (instances.length && !events.length)
      events = audit.filter((r) =>
        instances.some((i) => {
          const [s, n] = i.split("/");
          return (
            matches(
              r.path,
              "/variants/" + v + "/screens/" + s + "/nodes/" + n,
            ) ||
            [a, b].some((t) =>
              t.uses.get(r.path.split("/").slice(0, 3).join("/"))?.has(i),
            )
          );
        }),
      );
    const sources = affected.filter((k) => map[k]).map((k) => map[k]);
    return {
      ...e,
      actors: [...new Set(events.map((r) => r.actor))],
      ...(instances.length ? { instances } : {}),
      ...(sources.length === 1
        ? { source: sources[0] }
        : sources.length
          ? { sources }
          : { unmapped: true }),
    };
  });
}
