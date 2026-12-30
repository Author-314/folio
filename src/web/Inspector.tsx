import { Author, type Extras } from "./Author";
import React from "react";
import {
  ArrowUp,
  ArrowDown,
  Link,
  Type,
  Paintbrush,
  Image,
  Layers,
  Upload,
} from "lucide-react";
import {
  pointer,
  styles,
  type Design,
  type ElementNode,
  type Graph,
} from "../shared/design";
import { api } from "./api";
type Props = {
  extras: Extras;
  d: Design;
  root: string;
  path: string;
  select: (path: string) => void;
  width: number;
  update: (values: Record<string, unknown>) => void;
  assets: string[];
  error: (message: string) => void;
  uploading: (active: boolean) => void;
};
export function Inspector({
  d,
  root,
  path,
  select,
  width,
  update,
  assets,
  error,
  uploading,
  extras,
}: Props) {
  const n: ElementNode = pointer(d, path);
  const graph: Graph = pointer(d, path.split("/nodes/")[0]);
  const id = path.split("/").at(-1)!;
  const parent = Object.entries(graph.nodes).find(([, v]) =>
    v.children?.includes(id),
  );
  const active = Object.keys(n.at ?? {})
    .filter((k) => +k <= width)
    .at(-1);
  function move(step: number) {
    const siblings = parent![1].children!.slice(),
      index = siblings.indexOf(id);
    siblings.splice(index, 1);
    siblings.splice(index + step, 0, id);
    update({
      [path.split("/nodes/")[0] + "/nodes/" + parent![0] + "/children"]:
        siblings,
    });
  }
  const resolved = styles(n, d.tokens, width);
  function editStyle(k: string, value: string) {
    const min = Object.keys(n.at ?? {})
      .filter((m) => +m <= width && Object.hasOwn(n.at![m], k))
      .at(-1);
    const p = path + (min ? "/at/" + min : "/style");
    const next = { ...pointer(d, p), [k]: value };
    if (!value) delete next[k];
    update({ [p]: next });
  }
  const children = parent?.[1].children;
  return (
    <div className="fields">
      <h3>
        <Layers />
        Layer
      </h3>
      <div className="row">
        <select
          aria-label="Layer"
          value={path}
          onChange={(e) => select(e.target.value)}
        >
          {[
            root,
            ...Object.keys(d.components).map((c) => "/components/" + c),
          ].map((prefix) => (
            <optgroup
              key={prefix}
              label={
                prefix === root
                  ? "Screen"
                  : "Shared · " + prefix.split("/").pop()
              }
            >
              {Object.keys(pointer(d, prefix).nodes).map((key) => (
                <option key={key} value={prefix + "/nodes/" + key}>
                  {key} · {pointer(d, prefix).nodes[key].t}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          aria-label="Move up"
          disabled={!children || children[0] === id}
          onClick={() => move(-1)}
        >
          <ArrowUp />
        </button>
        <button
          aria-label="Move down"
          disabled={!children || children.at(-1) === id}
          onClick={() => move(1)}
        >
          <ArrowDown />
        </button>
      </div>
      {path.startsWith("/components") && (
        <p>Shared definition. Changes affect all instances.</p>
      )}
      {n.component && (
        <button
          onClick={() =>
            select(
              "/components/" +
                n.component +
                "/nodes/" +
                d.components[n.component!].root,
            )
          }
        >
          Edit shared {n.component}
        </button>
      )}
      {d.v === 2 && (
        <Author
          {...{
            d,
            root,
            path,
            select,
            width,
            update,
            assets,
            error,
            uploading,
            extras,
          }}
        />
      )}
      {(["text", "to", "alt", "label"] as const)
        .filter((k) => n[k] !== undefined && !(d.v === 2 && k === "to"))
        .map((k) => (
          <label key={k}>
            <span>
              {k === "to" ? <Link /> : <Type />}
              {
                {
                  to: "Destination",
                  text: "Text",
                  alt: "Alt text",
                  label: "Input label",
                }[k]
              }
            </span>
            <input
              value={n[k]}
              onChange={(e) => update({ [path + "/" + k]: e.target.value })}
            />
          </label>
        ))}
      {n.asset && (
        <>
          <label>
            <span>
              <Image />
              Image
            </span>
            <select
              value={d.assets[n.asset]}
              onChange={(e) =>
                update({ ["/assets/" + n.asset]: e.target.value })
              }
            >
              {[
                ...new Set([
                  ...assets.filter((a) => a.endsWith(".png")),
                  d.assets[n.asset],
                ]),
              ].map((a, i) => (
                <option key={a} value={a}>
                  Image {i + 1} · {a.slice(8, 16)}
                </option>
              ))}
            </select>
          </label>
          <label className="upload">
            <Upload />
            Replace shared image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                uploading(true);
                try {
                  const { ref } = await api("images", file);
                  update({ ["/assets/" + n.asset]: ref });
                } catch (e: any) {
                  error(e.message);
                } finally {
                  uploading(false);
                }
              }}
            />
          </label>
        </>
      )}
      <hr />
      <h3>
        <Paintbrush />
        Appearance
      </h3>
      {["color", "background-color"].map((k) => (
        <label key={k} className="inline">
          {k === "color" ? "Text color" : "Background"}
          <span className="swatch">
            <input
              type="color"
              aria-label={k + " picker"}
              value={
                /^#[a-fA-F0-9]{6}$/.test(resolved[k]) ? resolved[k] : "#ffffff"
              }
              onChange={(e) => editStyle(k, e.target.value)}
            />
            <input
              aria-label={k}
              value={resolved[k] ?? ""}
              placeholder="Inherit"
              onChange={(e) => editStyle(k, e.target.value)}
            />
          </span>
        </label>
      ))}
      <div className="pair">
        {["font-size", "border-radius", "padding", "gap"].map((k, i) => (
          <label key={k}>
            {["Font size", "Radius", "Padding", "Gap"][i]}
            <input
              placeholder="Auto"
              value={resolved[k] ?? ""}
              onChange={(e) => editStyle(k, e.target.value)}
            />
          </label>
        ))}
      </div>
      {active && <small>Showing overrides from {active}px.</small>}
    </div>
  );
}
