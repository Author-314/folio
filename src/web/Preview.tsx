import React, { useState, useLayoutEffect, useRef } from "react";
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
      else if (n.action) intent?.(d.actions[n.action].intent);
    }
    const props = {
      style,
      "data-node": key,
      "data-active": selected === path,
      tabIndex: onSelect && !instance && !play ? 0 : undefined,
      onClick: (e: React.MouseEvent) => {
        if (!play || n.to || n.t === "button") {
          e.preventDefault();
          e.stopPropagation();
          activate();
        }
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (!play && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          e.stopPropagation();
          activate();
        }
      },
    };
    const children = n.children?.map((id) => render(g, id, prefix, instance));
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
      case "image":
        return (
          <img
            {...props}
            key={key}
            alt={n.alt}
            src={"/api" + d.assets[n.asset!]}
          />
        );
      case "input":
        return (
          <label {...props} key={key}>
            {n.label}
            <input name={n.name} readOnly={!play} />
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
            {play && <button type="submit">Preview submission</button>}
          </form>
        );
      case "button":
        return (
          <button type="button" {...props} key={key}>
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
              {":host {display:block} *{box-sizing:border-box} main{background:white;overflow:hidden;font:16px Arial;color:black} input,button{font:inherit} " +
                (onSelect && !play
                  ? "[data-node]{cursor:pointer} [data-node]:hover:not(:has(:hover)){outline:2px dashed #7665ff;outline-offset:-2px} [data-active=true]{position:relative;z-index:1;outline:3px solid #7156ff!important;outline-offset:5px}"
                  : "")}
            </style>
            <main style={{ width, zoom: ratio }}>
              {render(g, g.root, "/variants/" + variant + "/screens/" + screen)}
            </main>
          </>,
          host,
        )}
    </div>
  );
}
