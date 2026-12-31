import { writeFileSync } from "node:fs";
import schema from "../design.schema.json" with { type: "json" };
const defs = schema.$defs;
const id = { $ref: "#/$defs/id" },
  label = { type: "string", pattern: "\\S", maxLength: 160 },
  bool = { type: "boolean" },
  color = { type: "string", pattern: "^#[a-fA-F0-9]{6}$" };
const num = (minimum, maximum) => ({ type: "number", minimum, maximum });
const record = (properties, required = Object.keys(properties)) => ({
  type: "object",
  additionalProperties: false,
  properties,
  required,
});
const map = (additionalProperties, maxProperties = 100) => ({
  type: "object",
  propertyNames: id,
  additionalProperties,
  maxProperties,
});
const vec = (a, b) => ({
  type: "array",
  items: num(a, b),
  minItems: 3,
  maxItems: 3,
});
const ref = (name) => ({ $ref: "#/$defs/" + name });
const box = record({
  x: num(0, 100),
  y: num(0, 100),
  w: num(1, 100),
  h: num(1, 100),
});
defs.hotspot = record(
  {
    label,
    to: label,
    box,
    at: {
      type: "object",
      propertyNames: { pattern: "^[1-9][0-9]{0,3}$" },
      additionalProperties: box,
    },
  },
  ["label", "to", "box"],
);
defs.frame = record({
  x: num(-500, 500),
  y: num(-500, 500),
  rotate: num(-360, 360),
  scale: num(0.1, 4),
  opacity: num(0, 1),
});
defs.timeline = record({
  trigger: { enum: ["entry", "viewport", "click", "hover"] },
  duration: num(50, 10000),
  delay: num(0, 5000),
  easing: { enum: ["linear", "ease", "ease-in", "ease-out", "ease-in-out"] },
  from: ref("frame"),
  to: ref("frame"),
  loop: bool,
});
defs.object = record(
  {
    kind: { enum: ["box", "sphere", "cylinder", "torus", "glb"] },
    position: vec(-20, 20),
    rotation: vec(-360, 360),
    scale: vec(0.01, 12),
    color,
    metal: num(0, 1),
    roughness: num(0, 1),
    spin: num(-2, 2),
    asset: id,
  },
  [
    "kind",
    "position",
    "rotation",
    "scale",
    "color",
    "metal",
    "roughness",
    "spin",
  ],
);
defs.scene = record(
  {
    renderer: { enum: ["webgl", "webgpu", "poster"] },
    background: color,
    poster: id,
    orbit: bool,
    camera: record({
      distance: num(2, 24),
      elevation: num(-1.3, 1.3),
      yaw: num(-6.3, 6.3),
    }),
    light: record({ key: num(0, 12), fill: num(0, 6), color }),
    objects: { ...map(ref("object"), 64), minProperties: 1 },
    markers: map(record({ label, to: label, object: id }), 12),
  },
  ["renderer", "background", "orbit", "camera", "light", "objects", "markers"],
);
defs.node.properties.t.enum.push("scene");
Object.assign(defs.node.properties, {
  scene: id,
  motion: id,
  hotspots: map(ref("hotspot"), 16),
});
defs.node.allOf.push({
  if: { properties: { t: { const: "scene" } } },
  then: { required: ["scene", "alt"] },
});
Object.assign(defs.screen.properties, {
  name: label,
  frame: record({
    x: { type: "integer", minimum: -1000000, maximum: 1000000 },
    y: { type: "integer", minimum: -1000000, maximum: 1000000 },
    w: { type: "integer", minimum: 1, maximum: 16384 },
    h: { type: "integer", minimum: 1, maximum: 32768 },
  }),
  standalone: bool,
  transition: id,
});
defs.screen.required.push("name");
Object.assign(defs.variant.properties, {
  start: id,
  order: {
    type: "array",
    items: id,
    minItems: 1,
    uniqueItems: true,
    maxItems: 60,
  },
  outside: { type: "array", items: label, uniqueItems: true, maxItems: 100 },
});
defs.variant.required.push("start", "order");
Object.assign(defs.action.properties, {
  kind: { enum: ["dialog", "tab", "select", "submit", "navigate"] },
  to: label,
});
Object.assign(schema.properties, {
  v: { const: 2 },
  project: record({ name: label, brief: { type: "string", maxLength: 12000 } }),
  scenes: map(ref("scene"), 24),
  timelines: map(ref("timeline")),
});
schema.required.push("project", "scenes", "timelines");
schema.properties.variants.minProperties = 0;
schema.title = "Design v2";
writeFileSync("design.v2.schema.json", JSON.stringify(schema, null, 2) + "\n");
