import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Minus,
  Maximize,
  Link2,
  Play,
  Pencil,
  Frame,
  Settings2,
  X,
} from "lucide-react";
import type { Design, Page, Rect } from "../shared/design";
import { flow, uid } from "../shared/flow";
import { Preview } from "./Preview";
const Thumbnail = React.memo(Preview);

type Tile = Rect & { variant: string; screen: string; page: Page; id: string };
function layout(d: Design) {
  const tiles: Tile[] = [];
  let y = 0;
  for (const [variant, v] of Object.entries(d.variants)) {
    let x = 0;
    for (const screen of v.order!) {
      const page = v.screens[screen];
      const tile = {
        variant,
        screen,
        id: variant + "/" + screen,
        page,
        ...(page.frame ?? { x, y, w: 1440, h: 900 }),
      };
      tiles.push(tile);
      x = Math.max(x, tile.x + tile.w + 160);
    }
    y = Math.max(y, ...tiles.map((t) => t.y + t.h + 200));
  }
  return tiles;
}

type Props = {
  children?: React.ReactNode;
  d: Design;
  selected: string;
  busy: boolean;
  choose: (variant: string, screen: string, mode?: "edit" | "play") => void;
  apply: (values: Record<string, unknown>) => Promise<boolean>;
};

export function Canvas({ d, selected, busy, choose, apply, children }: Props) {
  const world = useRef<HTMLDivElement>(null);
  const tiles = useMemo(() => layout(d), [d]);
  const links = useMemo(
    () => Object.keys(d.variants).map((v) => [v, flow(d, v).edges] as const),
    [d],
  );
  const current = tiles.find((t) => t.id === selected) ?? tiles[0];
  const [view, move] = useState({ x: 0, y: 0, k: 1 });
  const [modal, show] = useState<"add" | "design" | "settings" | "link">();
  const [offset, shift] = useState({ x: 0, y: 0 });
  const [connections, showConnections] = useState(() => tiles.length < 6);
  const drag = useRef<{
    x: number;
    y: number;
    tile?: Tile;
    left: number;
    top: number;
  } | null>(null);
  const right = Math.max(0, ...tiles.map((t) => t.x + t.w));
  function fit() {
    if (!tiles.length) return;
    const { clientWidth: w, clientHeight: h } = world.current!;
    const left = Math.min(...tiles.map((t) => t.x)),
      top = Math.min(...tiles.map((t) => t.y));
    const width = Math.max(...tiles.map((t) => t.x + t.w)) - left,
      height = Math.max(...tiles.map((t) => t.y + t.h)) - top;
    const k = Math.max(
      0.00005,
      Math.min(1, (w - 80) / width, (h - 120) / height),
    );
    move({
      x: (w - width * k) / 2 - left * k,
      y: (h - height * k) / 2 - top * k + 10,
      k,
    });
  }
  const layoutKey = tiles.map((t) => t.id + ":" + t.w + "x" + t.h).join(",");
  useLayoutEffect(() => {
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(world.current!);
    return () => observer.disconnect();
  }, [layoutKey]);
  function zoom(
    factor: number,
    x = world.current!.clientWidth / 2,
    y = world.current!.clientHeight / 2,
  ) {
    move((old) => {
      const k = Math.max(0.00005, Math.min(4, old.k * factor));
      return {
        k,
        x: x + ((old.x - x) * k) / old.k,
        y: y + ((old.y - y) * k) / old.k,
      };
    });
  }
  const { k } = view;
  const placed = tiles.map((t) => ({
    ...t,
    x: view.x + t.x * k + (t.id === drag.current?.tile?.id ? offset.x : 0),
    y: view.y + t.y * k + (t.id === drag.current?.tile?.id ? offset.y : 0),
    w: t.w * k,
    h: t.h * k,
  }));
  const edges = links.flatMap(([v, connections]) =>
    connections.flatMap((e, i) => {
      const a = placed.find((t) => t.variant === v && t.screen === e.from),
        b = placed.find((t) => t.variant === v && t.screen === e.end);
      if (!a || !b || a === b) return [];
      const dx = b.x + b.w / 2 - a.x - a.w / 2,
        dy = b.y + b.h / 2 - a.y - a.h / 2;
      const horizontal = Math.abs(dx) > (a.w + b.w) / 2;
      const x1 = a.x + (horizontal ? (dx > 0 ? a.w : 0) : a.w / 2),
        x2 = b.x + (horizontal ? (dx > 0 ? 0 : b.w) : b.w / 2);
      const y1 = a.y + (horizontal ? a.h / 2 : dy > 0 ? a.h : 0),
        y2 = b.y + (horizontal ? b.h / 2 : dy > 0 ? 0 : b.h);
      const mx = (x1 + x2) / 2,
        my = (y1 + y2) / 2;
      return [
        <path
          key={v + "/" + i}
          d={
            horizontal
              ? "M" +
                x1 +
                " " +
                y1 +
                " C" +
                mx +
                " " +
                y1 +
                " " +
                mx +
                " " +
                y2 +
                " " +
                x2 +
                " " +
                y2
              : "M" +
                x1 +
                " " +
                y1 +
                " C" +
                x1 +
                " " +
                my +
                " " +
                x2 +
                " " +
                my +
                " " +
                x2 +
                " " +
                y2
          }
          markerEnd="url(#canvas-arrow)"
        >
          <title>
            {a.page.name} · {e.label} → {b.page.name}
          </title>
        </path>,
      ];
    }),
  );
  const prefix = current
    ? "/variants/" + current.variant + "/screens/" + current.screen
    : "";
  const variant = current ? d.variants[current.variant] : undefined;
  const fresh = !variant || modal === "design";
  const others = tiles.filter(
    (t) => t.variant === current?.variant && t.id !== current?.id,
  );
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key)).trim();
    const name = field("name");
    const frame = {
      x: +field("x"),
      y: +field("y"),
      w: +field("w"),
      h: +field("h"),
    };
    const changes: Record<string, unknown> = {};
    let next: string | undefined;
    const target = !variant ? "a" : fresh ? uid() : current.variant;
    if (modal === "link") {
      const page = structuredClone(current.page),
        key = uid();
      const node = page.nodes[page.root];
      page.nodes[key] = { t: "link", text: name, to: "@" + field("dest") };
      if (["stack", "box", "grid"].includes(node.t) && !node.to)
        (node.children ??= []).push(key);
      else {
        const root = uid();
        page.nodes[root] = { t: "stack", children: [page.root, key] };
        page.root = root;
      }
      changes[prefix] = page;
    } else if (modal === "settings") {
      changes[prefix + "/frame"] = frame;
      changes[prefix + "/name"] = name;
      changes["/variants/" + current.variant + "/name"] = field("variant");
    } else {
      next = uid();
      const page: Page = {
        name,
        route: field("route"),
        frame,
        root: "main",
        nodes: { main: { t: "stack", children: [] } },
      };
      if (!fresh && variant) {
        const path = "/variants/" + current.variant;
        changes[path + "/screens/" + next] = page;
        changes[path + "/order"] = [...variant.order!, next];
      } else
        changes["/variants/" + target] = {
          name: field("variant"),
          start: next,
          order: [next],
          screens: { [next]: page },
        };
    }
    const saved = await apply(changes);
    show(undefined);
    if (saved && next) choose(target, next);
  }
  const initial =
    modal === "settings"
      ? current
      : {
          x: fresh ? 0 : right + 160,
          y:
            modal === "design"
              ? Math.max(...tiles.map((t) => t.y + t.h)) + 180
              : (current?.y ?? 0),
          w: current?.w,
          h: current?.h,
        };
  return (
    <section className="board" aria-label="Design canvas">
      <div className="canvas-tools">
        <button className="primary" disabled={busy} onClick={() => show("add")}>
          <Plus />
          Add frame
        </button>
        {current && (
          <>
            <button disabled={busy} onClick={() => show("design")}>
              <Plus />
              New design
            </button>
            <button disabled={busy} onClick={() => show("settings")}>
              <Settings2 />
              Frame settings
            </button>
            <button
              disabled={busy || !others.length}
              title="Add a navigation link to the selected frame"
              onClick={() => show("link")}
            >
              <Link2 />
              Connect
            </button>
            {edges.length > 0 && (
              <button
                aria-pressed={connections}
                onClick={() => showConnections(!connections)}
              >
                {connections ? "Hide links" : "Show links"}
              </button>
            )}
            <div className="spacer" />
            <button
              disabled={busy}
              onClick={() => choose(current.variant, current.screen, "edit")}
            >
              <Pencil />
              Edit
            </button>
            <button
              disabled={busy}
              onClick={() => choose(current.variant, current.screen, "play")}
            >
              <Play />
              Play
            </button>
          </>
        )}
      </div>
      <div
        className="free-space"
        ref={world}
        style={{ backgroundPosition: view.x + "px " + view.y + "px" }}
        onPointerDown={(e) => {
          if (e.button !== 0 || busy) return;
          const tile = tiles.find(
            (t) =>
              t.id ===
              (e.target as Element).closest<HTMLElement>("[data-tile]")?.dataset
                .tile,
          );
          if (tile) choose(tile.variant, tile.screen);
          drag.current = {
            tile,
            x: e.clientX,
            y: e.clientY,
            left: view.x,
            top: view.y,
          };
          (
            (e.target as Element).closest("[data-tile]") ?? e.currentTarget
          ).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start) return;
          const x = e.clientX - start.x,
            y = e.clientY - start.y;
          if (start.tile) shift({ x, y });
          else move({ ...view, x: start.left + x, y: start.top + y });
        }}
        onPointerCancel={() => {
          drag.current = null;
          shift({ x: 0, y: 0 });
        }}
        onPointerUp={(e) => {
          const start = drag.current,
            t = start?.tile;
          drag.current = null;
          shift({ x: 0, y: 0 });
          if (!start || !t) return;
          const dx = e.clientX - start.x,
            dy = e.clientY - start.y;
          if (Math.hypot(dx, dy) < 4) return;
          const clamp = (n: number) =>
            Math.max(-1000000, Math.min(1000000, Math.round(n)));
          void apply({
            ["/variants/" + t.variant + "/screens/" + t.screen + "/frame"]: {
              x: clamp(t.x + dx / k),
              y: clamp(t.y + dy / k),
              w: t.w,
              h: t.h,
            },
          });
        }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          zoom(
            Math.exp(-e.deltaY * 0.002),
            e.clientX - r.left,
            e.clientY - r.top,
          );
        }}
      >
        <svg className="canvas-lines" aria-label="Page connections">
          <defs>
            <marker
              id="canvas-arrow"
              viewBox="0 0 10 10"
              refX="10"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <polygon points="0,0 10,5 0,10" fill="currentColor" />
            </marker>
          </defs>
          {connections && edges}
        </svg>
        {placed.map((t) => (
          <div
            key={t.id}
            data-tile={t.id}
            className={"tile" + (selected === t.id ? " chosen" : "")}
            style={{ left: t.x, top: t.y, width: t.w, height: t.h }}
            role="button"
            tabIndex={0}
            aria-label={d.variants[t.variant].name + " / " + t.page.name}
            onKeyDown={(e) => {
              if (e.key === "Enter") choose(t.variant, t.screen, "edit");
              if (e.key === " ") choose(t.variant, t.screen);
            }}
            onDoubleClick={() => choose(t.variant, t.screen, "edit")}
          >
            <div className="tile-label">
              <Frame />
              <b title={d.variants[t.variant].name + " / " + t.page.name}>
                {t.w > 145 && d.variants[t.variant].name + " / "}
                {t.page.name}
              </b>
              <span>
                {Math.round(t.w / k)} × {Math.round(t.h / k)}
              </span>
            </div>
            <div
              inert
              className="tile-preview"
              style={{
                width: Math.round(t.w / k),
                height: Math.round(t.h / k),
                transform: "scale(" + k + ")",
              }}
            >
              <Thumbnail
                d={d}
                variant={t.variant}
                screen={t.screen}
                width={Math.round(t.w / k)}
                height={Math.round(t.h / k)}
              />
            </div>
          </div>
        ))}
      </div>
      {!tiles.length && children}
      <div className="canvas-zoom">
        <button aria-label="Zoom out" onClick={() => zoom(0.8)}>
          <Minus />
        </button>
        <button title="Actual size" onClick={() => zoom(1 / k)}>
          {+(100 * k).toFixed(2)}%
        </button>
        <button aria-label="Zoom in" onClick={() => zoom(1.25)}>
          <Plus />
        </button>
        <button aria-label="Fit canvas" onClick={fit}>
          <Maximize />
        </button>
      </div>
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show(undefined)}
        >
          <div className="heading">
            <h2>
              {modal === "link"
                ? "Connect frames"
                : modal === "settings"
                  ? "Frame settings"
                  : "New frame"}
            </h2>
            <div className="spacer" />
            <button aria-label="Close" onClick={() => show(undefined)}>
              <X />
            </button>
          </div>
          <form className="projects" onSubmit={submit}>
            <label>
              {modal === "link" ? "Link text" : "Frame name"}
              <input
                autoFocus
                name="name"
                required
                pattern=".*\S.*"
                maxLength={160}
                defaultValue={modal === "settings" ? current.page.name : ""}
              />
            </label>
            {modal === "link" ? (
              <label>
                Destination
                <select name="dest" required>
                  {others.map((t) => (
                    <option key={t.id} value={t.screen}>
                      {t.page.name} · {t.page.route}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                {(fresh || modal === "settings") && (
                  <label>
                    Design name
                    <input
                      name="variant"
                      required
                      maxLength={160}
                      defaultValue={
                        modal === "design"
                          ? ""
                          : (variant?.name ?? d.project?.name)
                      }
                    />
                  </label>
                )}
                {(modal === "add" || modal === "design") && (
                  <label>
                    Route
                    <input
                      name="route"
                      required
                      defaultValue={fresh ? "/" : ""}
                      placeholder="/about"
                    />
                  </label>
                )}
                <div className="pair">
                  {(["w", "h", "x", "y"] as const).map((key, i) => (
                    <label key={key}>
                      {["Width", "Height", "X", "Y"][i]}
                      <input
                        name={key}
                        type="number"
                        required
                        min={i < 2 ? 1 : -1000000}
                        max={[16384, 32768, 1000000, 1000000][i]}
                        defaultValue={initial[key]}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
            <button className="primary" disabled={busy}>
              {modal === "link" ? "Add link" : "Save frame"}
            </button>
          </form>
        </dialog>
      )}
    </section>
  );
}
