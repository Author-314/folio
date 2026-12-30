export type Style = Record<string, string | { token: string }>;
export type ElementNode = {
  t:
    | "text"
    | "link"
    | "button"
    | "box"
    | "stack"
    | "grid"
    | "form"
    | "input"
    | "image"
    | "instance";
  children?: string[];
  text?: string;
  asset?: string;
  alt?: string;
  to?: string;
  action?: string;
  component?: string;
  label?: string;
  name?: string;
  style?: Style;
  at?: Record<string, Style>;
};
export type Graph = { root: string; nodes: Record<string, ElementNode> };
export type Variant = {
  name: string;
  screens: Record<string, Graph & { route: string }>;
};
export type Locations = Record<string, { file: string; anchor: string }>;
export type Build = {
  rev: number;
  ref: string;
  map: Locations;
  checks: string[];
  preview?: string;
};
export type Design = {
  id: string;
  repo: string;
  v: 1;
  rev: number;
  variants: Record<string, Variant>;
  assets: Record<string, string>;
  tokens: Record<string, string | number>;
  components: Record<string, Graph>;
  actions: Record<string, { intent: string }>;
  approvals: Record<string, { rev: number; by: string }>;
  builds: Record<string, Build>;
};
export type Task = {
  id: string;
  task: string;
  repo: string;
  variant: string;
  rev: number;
  mode: "build" | "sync";
  status: "queued" | "claimed" | "completed" | "blocked" | "superseded";
  claimant?: string;
  detail?: string;
  reason?: string;
  prior?: number;
  approval: number;
};
export const maps = [
  "variants",
  "tokens",
  "assets",
  "components",
  "actions",
] as const;
export const properties =
  "color background-color font-family font-size font-weight font-style line-height letter-spacing text-align text-decoration text-transform white-space padding padding-top padding-bottom padding-left padding-right margin margin-top margin-bottom margin-left margin-right gap column-gap row-gap border border-radius border-color border-top border-bottom width max-width min-width height min-height max-height display flex-direction flex-wrap flex justify-content align-items align-self grid-template-columns grid-column object-fit object-position opacity overflow box-sizing".split(
    " ",
  );
export function styles(
  node: ElementNode,
  tokens: Design["tokens"],
  width: number,
) {
  const base: Style =
    node.t === "stack"
      ? { display: "flex", "flex-direction": "column" }
      : node.t === "grid"
        ? { display: "grid" }
        : {};
  const style = Object.assign(base, node.style);
  for (const [min, extra] of Object.entries(node.at ?? {}))
    if (+min <= width) Object.assign(style, extra);
  return Object.fromEntries(
    Object.entries(style).map(([k, v]) => [
      k,
      typeof v === "string" ? v : String(tokens[v.token]),
    ]),
  );
}
export function pointer(object: any, path: string) {
  return path
    .split("/")
    .slice(1)
    .reduce((o, k) => o?.[k], object);
}
export function assign(object: any, path: string, value: unknown) {
  const ix = path.lastIndexOf("/"),
    parent = pointer(object, path.slice(0, ix)),
    key = path.slice(ix + 1);
  if (value === undefined) delete parent[key];
  else parent[key] = value;
}
