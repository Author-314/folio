import React, { useState, useLayoutEffect, useRef } from "react";
import { useMotion } from "./motion";
import { Scene } from "./Scene";
import type { Rect } from "../shared/design";
import { createPortal } from "react-dom";
import { styles, type Graph, type Design } from "../shared/design.ts";
type Props = {
  d: Design;
  variant: string;
  screen: string;
  width: number;
  selected?: string;
  onSelect?: (path: string) => void;
  intent?: (label: string) => void;
  play?: boolean;
  paused?: boolean;
  scrub?: number;
  assetBase?: string;
  draw?: string;
  onDraw?: (r: Rect) => void;
  selectObject?: (id: string) => void;
  zoom?: (ratio: number) => void;
};
export function Preview({
  d,
  variant,
  screen,
  width,
  selected,
  onSelect,
  intent,
  play,
  zoom,
  paused = false,
  scrub,
  assetBase = "/api",
  draw,
  onDraw,
  selectObject,
}: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<ShadowRoot>();
  const [ratio, setRatio] = useState(1);
  useLayoutEffect(() => {
    const el = frame.current!;
    setHost(el.shadowRoot ?? el.attachShadow({ mode: "open" }));
    function resize(available: number) {
      const scale = Math.min(available / width, 1);
      setRatio(scale);
      zoom?.(Math.round(scale * 100));
    }
    resize(el.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) =>
      resize(entry.contentRect.width),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);
  const [message, notify] = useState(""),
    [choice, choose] = useState("");
  const page = d.variants[variant].screens[screen];
  useMotion(host, d.timelines, screen, !!play, paused, scrub);
  const drag = useRef<[number, number] | null>(null);
  function render(
    g: Graph,
    key: string,
    prefix: string,
    instance?: string,
  ): React.ReactNode {
    const n = g.nodes[key],
      path = prefix + "/nodes/" + key,
      selection = instance ?? path;
    const s = styles(n, d.tokens, width);
    const style = Object.fromEntries(
      Object.entries(s)
        .filter(([k, v]) => !/[\\;{}@]|url\s*\(/i.test(v))
        .map(([k, v]) => [
          k.replace(/-([a-z])/g, (_, c) => c.toUpperCase()),
          v,
        ]),
    );
    function activate() {
      if (!play) onSelect?.(selection);
      else if (n.to) intent?.(n.to);
      else if (n.action) {
        const a = d.actions[n.action];
        if (a.to) intent?.(a.to);
        else if (a.kind === "select" || a.kind === "tab") choose(a.intent);
        else notify(a.intent);
      }
    }
    const props = {
      style,
      "data-node": key,
      "data-motion": n.motion,
      "data-active": selected === path,
      tabIndex:
        (onSelect && !instance && !play) ||
        (play &&
          (n.to ||
            (n.motion &&
              ["click", "hover"].includes(
                d.timelines?.[n.motion]?.trigger ?? "",
              ))))
          ? 0
          : undefined,
      role: play && n.to && n.t !== "link" ? "link" : undefined,
      onClick: (e: React.MouseEvent) => {
        if (!play || n.to || n.t === "button") {
          e.preventDefault();
          e.stopPropagation();
          activate();
        }
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (
          play &&
          n.motion &&
          d.timelines?.[n.motion]?.trigger === "click" &&
          n.t !== "button" &&
          n.t !== "link" &&
          e.target === e.currentTarget &&
          [" ", "Enter"].includes(e.key)
        ) {
          e.preventDefault();
          (e.currentTarget as HTMLElement).click();
          return;
        }
        if (
          (!play || (n.to && n.t !== "link" && e.target === e.currentTarget)) &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          e.stopPropagation();
          activate();
        }
      },
    };
    const children = n.children?.map((id) => render(g, id, prefix, instance));
    if (n.t === "scene" || n.t === "image" || n.hotspots) {
      const editing = draw?.startsWith(path + "/hotspots/") && !play;
      const relative = (e: React.PointerEvent<HTMLDivElement>) => {
        const bounds = e.currentTarget.getBoundingClientRect();
        return [
          Math.min(
            100,
            Math.max(
              0,
              Math.round((100 * (e.clientX - bounds.left)) / bounds.width),
            ),
          ),
          Math.min(
            100,
            Math.max(
              0,
              Math.round((100 * (e.clientY - bounds.top)) / bounds.height),
            ),
          ),
        ] as [number, number];
      };
      return (
        <div
          {...props}
          key={key}
          aria-label={n.alt}
          style={{
            ...style,
            position: "relative",
            touchAction: editing ? "none" : undefined,
          }}
          onPointerDown={(e) => {
            if (editing) {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = relative(e);
            }
          }}
          onPointerUp={(e) => {
            if (editing && drag.current) {
              const [x, y] = drag.current,
                [a, b] = relative(e);
              drag.current = null;
              if (a !== x && b !== y)
                onDraw?.({
                  x: Math.min(x, a),
                  y: Math.min(y, b),
                  w: Math.abs(a - x),
                  h: Math.abs(b - y),
                });
            }
          }}
        >
          {n.t === "image" ? (
            <img
              draggable={false}
              alt={n.alt}
              src={assetBase + d.assets[n.asset!]}
              style={{
                width: "100%",
                display: "block",
                height: style.height,
                objectFit: style.objectFit as React.CSSProperties["objectFit"],
                objectPosition: style.objectPosition,
              }}
            />
          ) : n.scene ? (
            <Scene
              defaultTo={n.to}
              data={d.scenes![n.scene]}
              assets={d.assets}
              base={assetBase}
              play={!!play}
              paused={paused}
              thumbnail={!onSelect && !play}
              select={(id) => {
                onSelect?.(selection);
                selectObject?.(id);
              }}
              go={(to) => intent?.(to)}
            />
          ) : (
            children
          )}
          {Object.entries(n.hotspots ?? {}).map(([id, h]) => {
            let b = h.box;
            for (const [min, r] of Object.entries(h.at ?? {}))
              if (+min <= width) b = r;
            return (
              <button
                key={id}
                className="spot"
                aria-label={h.label}
                type="button"
                tabIndex={play ? 0 : -1}
                style={{
                  position: "absolute",
                  top: b.y + "%",
                  left: b.x + "%",
                  width: b.w + "%",
                  height: b.h + "%",
                  border: play ? "0" : "2px dashed #5941ee",
                  background: play ? "transparent" : "#7156ff28",
                  cursor: "pointer",
                  padding: 0,
                  pointerEvents: editing ? "none" : "auto",
                }}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (play) intent?.(h.to);
                  else onSelect?.(selection);
                }}
              >
                {!play && <span>{h.label}</span>}
              </button>
            );
          })}
        </div>
      );
    }
    switch (n.t) {
      case "link":
        return (
          <a {...props} key={key} href="#">
            {n.text}
          </a>
        );
      case "text":
        return (
          <div {...props} key={key}>
            {n.text}
          </div>
        );
      case "input":
        return (
          <label {...props} key={key}>
            {n.label}
            <input
              name={n.name}
              type={n.name === "email" ? "email" : "text"}
              required
              readOnly={!play}
              autoComplete="off"
            />
          </label>
        );
      case "form":
        return (
          <form
            {...props}
            key={key}
            onSubmit={(e) => {
              e.preventDefault();
              activate();
            }}
          >
            {children}
            {play && (
              <button type="submit">{n.label ?? "Preview submission"}</button>
            )}
          </form>
        );
      case "button":
        return (
          <button
            type="button"
            {...props}
            key={key}
            aria-pressed={
              n.action &&
              ["select", "tab"].includes(d.actions[n.action]?.kind ?? "")
                ? choice === d.actions[n.action].intent
                : undefined
            }
          >
            {n.text}
          </button>
        );
      case "instance": {
        const c = d.components[n.component!];
        return (
          <div {...props} key={key}>
            {render(c, c.root, "/components/" + n.component, selection)}
          </div>
        );
      }
      default:
        return (
          <div {...props} key={key}>
            {children}
          </div>
        );
    }
  }
  const g = d.variants[variant].screens[screen];
  return (
    <div ref={frame} className="frame" style={{ maxWidth: width }}>
      {host &&
        createPortal(
          <>
            <style>
              {":host {display:block} *{box-sizing:border-box} button:focus-visible,a:focus-visible,[role=link]:focus-visible{outline:4px solid #6944ed!important;outline-offset:-4px}button,a,[role=link]{cursor:pointer}.spot span{background:#5941ee;color:white;font:14px Arial;padding:4px}.scene-box{position:relative;isolation:isolate;height:100%;min-height:260px;overflow:hidden}.scene-box canvas,.scene-box img,.scene-box svg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.scene-box canvas{touch-action:pan-y;cursor:grab}.marker{position:absolute;bottom:16px;left:20px;padding:12px 19px;border-radius:30px;border:0;background:white;color:#232327;font:600 16px Arial}.engine{position:absolute;right:12px;top:12px;font:12px Arial;padding:5px;color:#343233;background:#ffffffbd;border-radius:6px}main{background:white;overflow:hidden;font:16px Arial;color:black} input,button{font:inherit}button[aria-pressed=true]{outline:3px solid currentColor;outline-offset:3px}form label{display:grid;gap:8px}form input,form button{padding:13px;background:#ffffff;border:1px solid #9da4a2;border-radius:9px;color:#20221e}form button{background:#eb531d;color:white;border-color:transparent} " +
                (onSelect && !play
                  ? "[data-node]{cursor:pointer} [data-node]:hover:not(:has(:hover)){outline:2px dashed #7665ff;outline-offset:-2px} [data-active=true]{position:relative;z-index:1;outline:3px solid #7156ff!important;outline-offset:5px}"
                  : "")}
            </style>
            <main data-motion={page.transition} style={{ width, zoom: ratio }}>
              {render(g, g.root, "/variants/" + variant + "/screens/" + screen)}
              {choice && (
                <output role="status" style={{ display: "block", padding: 16 }}>
                  {choice}
                </output>
              )}
              {message && (
                <dialog
                  ref={(el) => {
                    if (el && !el.open) el.showModal();
                  }}
                  onClose={() => notify("")}
                >
                  <p>{message}</p>
                  <button onClick={() => notify("")}>Close</button>
                </dialog>
              )}
            </main>
          </>,
          host,
        )}
    </div>
  );
}
