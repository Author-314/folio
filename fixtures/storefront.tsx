import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Preview } from "./web/Preview";
import type { Design } from "./shared/design";
import { resolvePage, start } from "./shared/flow";
import source from "./design.json";
const d = source as unknown as Design;
const variant = Object.keys(d.variants)[0],
  v = d.variants[variant];
const route = () => resolvePage(v, location.pathname) ?? start(v);
function Storefront() {
  const [page, set] = useState(route),
    [width, size] = useState(innerWidth),
    [paused, pause] = useState(false);
  useEffect(() => {
    window.onpopstate = () => set(route());
    window.onresize = () => size(innerWidth);
  }, []);
  useEffect(() => {
    document.title = v.screens[page].name + " · " + d.project!.name;
    window.scrollTo(0, 0);
  }, [page]);
  return (
    <>
      <Preview
        key={page}
        d={d}
        variant={variant}
        screen={page}
        width={width}
        play
        assetBase=""
        paused={paused}
        intent={(to) => {
          const id = resolvePage(v, to);
          if (id) {
            history.pushState(null, "", v.screens[id].route);
            set(id);
          }
        }}
      />
      <button
        style={{
          position: "fixed",
          bottom: 14,
          right: 14,
          border: "1px solid #ddd9cf",
          color: "#4a453f",
          background: "#fffefb",
          borderRadius: 24,
          padding: "10px 15px",
          font: "13px Arial",
          cursor: "pointer",
        }}
        onClick={() => pause(!paused)}
      >
        {paused ? "Resume motion" : "Pause motion"}
      </button>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Storefront />);
