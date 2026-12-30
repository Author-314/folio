export type Rect = { x: number; y: number; w: number; h: number };
export type Hotspot = {
  label: string;
  to: string;
  box: Rect;
  at?: Record<string, Rect>;
};
export type Frame = {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  opacity: number;
};
export type Timeline = {
  trigger: "entry" | "viewport" | "click" | "hover";
  duration: number;
  delay: number;
  easing: "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out";
  from: Frame;
  to: Frame;
  loop: boolean;
};
export type Vec = [number, number, number];
export type Item = {
  kind: "box" | "sphere" | "cylinder" | "torus" | "glb";
  position: Vec;
  rotation: Vec;
  scale: Vec;
  color: string;
  metal: number;
  roughness: number;
  spin: number;
  asset?: string;
};
export type SceneData = {
  renderer: "webgpu" | "webgl" | "poster";
  background: string;
  poster?: string;
  orbit: boolean;
  camera: { distance: number; elevation: number; yaw: number };
  light: { key: number; fill: number; color: string };
  objects: Record<string, Item>;
  markers: Record<string, { object: string; label: string; to: string }>;
};
export type DemoAction = {
  intent: string;
  kind?: "navigate" | "dialog" | "select" | "tab" | "submit";
  to?: string;
};
export type Target = "root" | "showroom";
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
    | "instance"
    | "scene";
  scene?: string;
  motion?: string;
  hotspots?: Record<string, Hotspot>;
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
export type Page = Graph & {
  route: string;
  name?: string;
  standalone?: boolean;
  transition?: string;
};
export type Variant = {
  start?: string;
  order?: string[];
  outside?: string[];
  name: string;
  screens: Record<string, Page>;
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
  v: 1 | 2;
  project?: { name: string; brief: string };
  scenes?: Record<string, SceneData>;
  timelines?: Record<string, Timeline>;
  rev: number;
  variants: Record<string, Variant>;
  assets: Record<string, string>;
  tokens: Record<string, string | number>;
  components: Record<string, Graph>;
  actions: Record<string, DemoAction>;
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
