import React from "react";
import {
  pointer,
  type Design,
  type ElementNode,
  type Item,
  type SceneData,
  type Timeline,
} from "../shared/design";
import { uid } from "../shared/flow";
import { Destination } from "./Projects";
import { preset } from "./motion";
import { api } from "./api";
import type { Edits } from "./draft";

export type Extras = {
  drawing: (p: string) => void;
  draw: string;
  scrub?: number;
  setScrub: (n?: number) => void;
  pickObject: string;
  selectObject: (id: string) => void;
};
type Props = {
  d: Design;
  root: string;
  path: string;
  width: number;
  select: (path: string) => void;
  update: (v: Edits) => void;
  extras: Extras;
  error: (s: string) => void;
  uploading: (b: boolean) => void;
  assets: string[];
};
export function item(kind: Item["kind"], color = "#f48c32"): Item {
  return {
    kind,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1.6, 1.6, 1.6],
    color,
    metal: 0.08,
    roughness: 0.4,
    spin: 0,
  };
}
export function scene(): SceneData {
  return {
    renderer: "webgpu",
    background: "#efe9df",
    camera: { distance: 6, elevation: 0.22, yaw: 0.28 },
    light: { key: 3, fill: 1.6, color: "#ffffff" },
    objects: { shape: item("box") },
    orbit: true,
    markers: {},
  };
}
export function Author({
  d,
  root,
  path,
  width,
  select,
  update,
  extras,
  error,
  uploading,
  assets,
}: Props) {
  const n: ElementNode = pointer(d, path),
    page = pointer(d, root),
    v = d.variants[root.split("/")[2]],
    { draw, drawing, setScrub, scrub, selectObject, pickObject } = extras;
  const first =
    "@" + (v.order!.find((k) => k !== root.split("/")[4]) ?? v.start);
  const key = n.scene,
    model = key && d.scenes![key],
    sp = "/scenes/" + key;
  const field = (p: string, val: unknown) => update({ [p]: val });
  function number(
    label: string,
    p: string,
    value: number,
    min: number,
    max: number,
    step = 0.1,
  ) {
    return (
      <label key={p}>
        {label}
        <input
          aria-label={label}
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) =>
            field(p, Math.min(max, Math.max(min, +e.target.value)))
          }
        />
      </label>
    );
  }
  function effect(id: string | undefined, dest: string, transition = false) {
    const t = id && d.timelines![id],
      p = "/timelines/" + id;
    function change(delta: Partial<Timeline>) {
      for (const [name, value] of Object.entries(delta))
        field(p + "/" + name, value);
    }
    return (
      <details>
        <summary>
          {transition ? "Page transition" : "Element motion"} · {id ?? "Off"}
        </summary>
        <div className="tools">
          <select
            aria-label={transition ? "Page preset" : "Element preset"}
            value={id ?? ""}
            onChange={(e) => {
              const k = e.target.value;
              if (k.startsWith("preset:")) {
                const name = uid();
                update({
                  [dest]: name,
                  ["/timelines/" + name]: preset(k.split(":")[1]),
                });
              } else field(dest, k || undefined);
            }}
          >
            <option value="">Off</option>
            {["Fade", "Rise", "Zoom"].map((k) => (
              <option key={k} value={"preset:" + k}>
                {k}
              </option>
            ))}
            {Object.keys(d.timelines!).map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          {t && (
            <>
              {!transition && (
                <label>
                  Trigger
                  <select
                    value={t.trigger}
                    onChange={(e) =>
                      change({ trigger: e.target.value as Timeline["trigger"] })
                    }
                  >
                    {["entry", "viewport", "click", "hover"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="pair">
                {number(
                  "Duration (ms)",
                  p + "/duration",
                  t.duration,
                  50,
                  10000,
                  50,
                )}
                {number("Delay (ms)", p + "/delay", t.delay, 0, 5000, 50)}
              </div>
              <label>
                Easing
                <select
                  value={t.easing}
                  onChange={(e) =>
                    change({ easing: e.target.value as Timeline["easing"] })
                  }
                >
                  {["linear", "ease", "ease-in", "ease-out", "ease-in-out"].map(
                    (k) => (
                      <option key={k}>{k}</option>
                    ),
                  )}
                </select>
              </label>
              {!transition && (
                <label>
                  <input
                    type="checkbox"
                    checked={t.loop}
                    onChange={(e) => change({ loop: e.target.checked })}
                  />{" "}
                  Repeat
                </label>
              )}
              {(["from", "to"] as const).map((side) => (
                <details key={side}>
                  <summary>{side} keyframe</summary>
                  <div className="pair">
                    {(["x", "y", "rotate", "scale", "opacity"] as const).map(
                      (k, i) =>
                        number(
                          k,
                          p + "/" + side + "/" + k,
                          t[side][k],
                          [-500, -500, -360, 0.1, 0][i],
                          [500, 500, 360, 4, 1][i],
                        ),
                    )}
                  </div>
                </details>
              ))}
              <label>
                Scrub timeline
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={(scrub ?? 1) * 100}
                  onChange={(e) => setScrub(+e.target.value / 100)}
                />
              </label>
              <button onClick={() => setScrub()}>Reset preview</button>
            </>
          )}
        </div>
      </details>
    );
  }
  function sceneTools(data: SceneData) {
    const id = Object.hasOwn(data.objects, pickObject)
        ? pickObject
        : Object.keys(data.objects)[0],
      obj = data.objects[id],
      p = sp + "/objects/" + id;
    function add(kind: Item["kind"], asset?: string) {
      const k = uid();
      field(sp + "/objects/" + k, {
        ...item(kind),
        ...(asset ? { asset } : {}),
      });
      selectObject(k);
    }
    return (
      <details open>
        <summary>3D scene · {key}</summary>
        <div className="tools">
          <label>
            Renderer
            <select
              value={data.renderer}
              onChange={(e) => field(sp + "/renderer", e.target.value)}
            >
              <option value="webgpu">WebGPU preferred</option>
              <option value="webgl">WebGL</option>
              <option value="poster">Poster</option>
            </select>
          </label>
          <label>
            Object
            <select value={id} onChange={(e) => selectObject(e.target.value)}>
              {Object.keys(data.objects).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <div className="pair">
            <label>
              Material
              <input
                type="color"
                aria-label="Material"
                value={obj.color}
                onChange={(e) => field(p + "/color", e.target.value)}
              />
            </label>
            {number("Spin", p + "/spin", obj.spin, -2, 2)}
            {number("Roughness", p + "/roughness", obj.roughness, 0, 1)}
            {number("Metallic", p + "/metal", obj.metal, 0, 1)}
          </div>
          {(["position", "rotation", "scale"] as const).map((prop, i) => (
            <label key={prop}>
              {prop}
              <span className="row">
                {obj[prop].map((value, j) => (
                  <input
                    type="number"
                    step={i === 1 ? 5 : 0.1}
                    key={j}
                    value={value}
                    aria-label={prop + " " + "XYZ"[j]}
                    onChange={(e) =>
                      field(
                        p + "/" + prop,
                        obj[prop].map((v, k) =>
                          k === j ? +e.target.value : v,
                        ),
                      )
                    }
                  />
                ))}
              </span>
            </label>
          ))}
          <details>
            <summary>Camera & lights</summary>
            <div className="pair">
              {number(
                "Distance",
                sp + "/camera/distance",
                data.camera.distance,
                2,
                24,
              )}
              {number(
                "Elevation",
                sp + "/camera/elevation",
                data.camera.elevation,
                -1.3,
                1.3,
              )}
              {number("Yaw", sp + "/camera/yaw", data.camera.yaw, -6.3, 6.3)}
              {number("Key light", sp + "/light/key", data.light.key, 0, 12)}
              {number("Fill light", sp + "/light/fill", data.light.fill, 0, 6)}
              <label>
                Light color
                <input
                  type="color"
                  value={data.light.color}
                  onChange={(e) => field(sp + "/light/color", e.target.value)}
                />
              </label>
            </div>
            <label>
              <input
                type="checkbox"
                checked={data.orbit}
                onChange={(e) => field(sp + "/orbit", e.target.checked)}
              />{" "}
              Orbit
            </label>
          </details>
          <select
            aria-label="Add object"
            value=""
            onChange={(e) => add(e.target.value as Item["kind"])}
          >
            <option disabled value="">
              Add object
            </option>
            {["sphere", "box", "cylinder", "torus"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <label>
            Import GLB
            <input
              type="file"
              accept=".glb"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                uploading(true);
                try {
                  const { ref } = await api("models", file);
                  const a = uid();
                  field("/assets/" + a, ref);
                  add("glb", a);
                } catch (e) {
                  error(String(e));
                } finally {
                  uploading(false);
                }
              }}
            />
          </label>
          <label>
            Poster
            <select
              value={data.poster ?? ""}
              onChange={(e) =>
                field(sp + "/poster", e.target.value || undefined)
              }
            >
              <option value="">Automatic</option>
              {Object.keys(d.assets)
                .filter((k) => d.assets[k].endsWith(".png"))
                .map((k) => (
                  <option key={k}>{k}</option>
                ))}
            </select>
          </label>
          {Object.entries(data.markers).map(([k, m]) => (
            <div key={k}>
              <input
                value={m.label}
                aria-label="Marker label"
                onChange={(e) =>
                  field(sp + "/markers/" + k + "/label", e.target.value)
                }
              />
              <Destination
                v={v}
                value={m.to}
                label="Marker destination"
                onChange={(to) => field(sp + "/markers/" + k + "/to", to)}
              />
            </div>
          ))}
          <button
            onClick={() =>
              field(sp + "/markers/" + uid(), {
                label: "Explore " + id,
                object: id,
                to: first,
              })
            }
          >
            Add marker to {id}
          </button>
        </div>
      </details>
    );
  }
  const action = n.action && d.actions[n.action];
  return (
    <div className="tools">
      <details open>
        <summary>Interactions</summary>
        <div className="tools">
          {["link", "image", "box", "stack", "scene"].includes(n.t) && (
            <Destination
              v={v}
              value={n.to}
              onChange={(to) => field(path + "/to", to)}
            />
          )}
          {action && (
            <>
              <label>
                Action
                <select
                  value={action.kind ?? "dialog"}
                  onChange={(e) =>
                    field("/actions/" + n.action, {
                      kind: e.target.value,
                      intent: action.intent,
                      ...(["navigate", "submit"].includes(e.target.value)
                        ? { to: first }
                        : {}),
                    })
                  }
                >
                  {["navigate", "submit", "dialog", "tab", "select"].map(
                    (k) => (
                      <option key={k}>{k}</option>
                    ),
                  )}
                </select>
              </label>
              <input
                aria-label="Action text"
                value={action.intent}
                onChange={(e) =>
                  field("/actions/" + n.action + "/intent", e.target.value)
                }
              />
              {action.to && (
                <Destination
                  v={v}
                  value={action.to}
                  onChange={(to) => field("/actions/" + n.action + "/to", to)}
                />
              )}
            </>
          )}
          {Object.entries(n.hotspots ?? {}).map(([id, h]) => {
            const hp = path + "/hotspots/" + id;
            return (
              <div key={id} className="tools">
                <label>
                  Touch area
                  <input
                    value={h.label}
                    onChange={(e) => field(hp + "/label", e.target.value)}
                  />
                </label>
                <Destination
                  label="Touch destination"
                  v={v}
                  value={h.to}
                  onChange={(to) => field(hp + "/to", to)}
                />
                <button onClick={() => drawing(draw ? "" : hp + "/box")}>
                  {draw ? "Drag on the preview" : "Redraw area"}
                </button>
                {width > 768 && (
                  <button
                    onClick={() => {
                      if (!h.at) field(hp + "/at", {});
                      drawing(hp + "/at/768");
                    }}
                  >
                    Draw desktop override
                  </button>
                )}
                <button
                  onClick={() => {
                    drawing("");
                    field(hp, undefined);
                  }}
                >
                  Remove touch area
                </button>
              </div>
            );
          })}
          {["image", "box", "stack", "scene"].includes(n.t) && (
            <button
              onClick={() => {
                const id = uid();
                field(path + "/hotspots", {
                  ...n.hotspots,
                  [id]: {
                    label: "View details",
                    to: first,
                    box: { x: 20, y: 20, w: 60, h: 60 },
                  },
                });
                drawing(path + "/hotspots/" + id + "/box");
              }}
            >
              Draw touch area
            </button>
          )}
        </div>
      </details>
      {model && sceneTools(model)}
      {effect(n.motion, path + "/motion")}
      {effect(page.transition, root + "/transition", true)}
      {!model && (
        <button
          onClick={() => {
            const host = path.startsWith("/components/")
              ? path.split("/nodes/")[0]
              : root;
            const graph = pointer(d, host),
              g = graph.nodes[graph.root],
              id = uid(),
              sceneId = uid();
            const node = {
              t: "scene",
              scene: sceneId,
              alt: "Product view",
              style: { height: "460px" },
            };
            const values: Edits = {
              ["/scenes/" + sceneId]: scene(),
              [host + "/nodes/" + id]: node,
            };
            if (["stack", "grid", "box"].includes(g.t))
              values[host + "/nodes/" + graph.root + "/children"] = [
                ...(g.children ?? []),
                id,
              ];
            else {
              const k = uid();
              values[host + "/root"] = k;
              values[host + "/nodes/" + k] = {
                t: "stack",
                children: [graph.root, id],
              };
            }
            update(values);
            select(host + "/nodes/" + id);
          }}
        >
          Add 3D section
        </button>
      )}
    </div>
  );
}
