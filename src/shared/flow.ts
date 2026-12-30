import { assign, type Design, type Graph, type Variant } from "./design";
export const uid = () => "id" + crypto.randomUUID().slice(0, 12);
export const start = (v: Variant) => v.start ?? Object.keys(v.screens)[0];
export function resolvePage(v: Variant, to: string) {
  return Object.keys(v.screens).find(
    (k) => to === "@" + k || v.screens[k].route === to,
  );
}
export function projectPatch(id: string, name: string, brief: string) {
  const page = {
    route: "/",
    name: "Home",
    root: "main",
    nodes: {
      main: {
        t: "stack",
        children: ["title"],
        style: { padding: "48px", gap: "24px" },
      },
      title: { t: "text", text: name, style: { "font-size": "44px" } },
    },
  };
  return {
    op: "patch" as const,
    id,
    base: 0,
    set: {
      "/project": { name, brief },
      "/variants/a": {
        name: "Concept A",
        start: "home",
        order: ["home"],
        screens: { home: page },
      },
    },
  };
}
export function flow(d: Design, key: string) {
  const v = d.variants[key],
    edges: {
      from: string;
      path: string;
      origin: string;
      label: string;
      to: string;
      end?: string;
    }[] = [];
  function visit(g: Graph, prefix: string, from: string) {
    for (const [id, n] of Object.entries(g.nodes)) {
      const origin = prefix + "/nodes/" + id;
      function edge(path: string, label: string, to: string) {
        edges.push({ from, path, origin, label, to, end: resolvePage(v, to) });
      }
      if (n.to) edge(origin + "/to", n.text ?? id, n.to);
      const a = n.action && d.actions[n.action];
      if (a && a.to) edge("/actions/" + n.action + "/to", a.intent, a.to);
      for (const [h, spot] of Object.entries(n.hotspots ?? {}))
        edge(origin + "/hotspots/" + h + "/to", spot.label, spot.to);
      if (n.scene)
        for (const [m, marker] of Object.entries(
          d.scenes?.[n.scene]?.markers ?? {},
        ))
          edge(
            "/scenes/" + n.scene + "/markers/" + m + "/to",
            marker.label,
            marker.to,
          );
      if (n.component)
        visit(d.components[n.component], "/components/" + n.component, from);
    }
  }
  for (const [id, g] of Object.entries(v.screens))
    visit(g, "/variants/" + key + "/screens/" + id, id);
  const seen = new Set([
    start(v),
    ...Object.keys(v.screens).filter((k) => v.screens[k].standalone),
  ]);
  for (const from of seen)
    for (const edge of edges)
      if (edge.from === from && edge.end) seen.add(edge.end);
  return {
    edges,
    unreachable: Object.keys(v.screens).filter((k) => !seen.has(k)),
  };
}
export function upgrade(d: Design) {
  const variants = structuredClone(d.variants);
  for (const [key, v] of Object.entries(variants)) {
    v.order = Object.keys(v.screens);
    v.start = v.order[0];
    for (const [id, page] of Object.entries(v.screens)) page.name = id;
    v.outside = [
      ...new Set(
        flow(d, key)
          .edges.filter((e) => !e.end)
          .map((e) => e.to),
      ),
    ];
  }
  return { "/project": { name: d.id, brief: "" }, "/variants": variants };
}
// Rewriting shared edges is only safe when all users still resolve the destination.
export function changePage(
  d: Design,
  key: string,
  page: string,
  route: string | null,
  replacement?: string,
) {
  const copy = structuredClone(d),
    v = copy.variants[key];
  const edits: Record<string, unknown> = {};
  const inbound = flow(d, key).edges.filter((e) => e.end === page);
  const dest = route === null ? replacement : page;
  if (!dest || !Object.hasOwn(v.screens, dest) || (!route && dest === page))
    throw Error("Choose another page first.");
  for (const edge of inbound) {
    if (edge.path.startsWith("/variants/")) assign(copy, edge.path, "@" + dest);
    else if (edge.to !== "@" + dest) {
      if (
        Object.keys(d.variants).some(
          (k) =>
            k !== key && flow(d, k).edges.some((e) => e.path === edge.path),
        )
      )
        throw Error(
          "Retarget the shared interaction in Page flow before changing this page.",
        );
      edits[edge.path] = "@" + dest;
    }
  }
  if (route === null) {
    delete v.screens[page];
    v.order = v.order!.filter((k) => k !== page);
    if (v.start === page) v.start = dest;
  } else v.screens[page].route = route;
  edits["/variants/" + key] = v;
  return edits;
}
