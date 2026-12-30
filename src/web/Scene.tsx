import React, { useEffect, useRef, useState } from "react";
import type { SceneData } from "../shared/design";
import { geometry } from "../shared/glb";

type Props = {
  data: SceneData;
  assets: Record<string, string>;
  base: string;
  play: boolean;
  paused: boolean;
  thumbnail: boolean;
  select: (id: string) => void;
  defaultTo?: string;
  go: (to: string) => void;
};
export function Scene(props: Props) {
  const { data, assets, base, play, thumbnail } = props;
  const root = useRef<HTMLDivElement>(null),
    latest = useRef(props);
  latest.current = props;
  const [engine, show] = useState("Poster");
  const signature = JSON.stringify([data, assets]);
  useEffect(() => {
    show("Poster");
    if (thumbnail || data.renderer === "poster") return;
    const el = root.current!,
      abort = new AbortController(),
      { signal } = abort;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false,
      started = false,
      raf = 0,
      render: () => void = () => {},
      free = () => {};
    function schedule() {
      if (visible && !signal.aborted && !document.hidden && !raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          try {
            render();
          } catch {
            free();
            show("Poster");
            abort.abort();
          }
        });
    }
    async function mount() {
      const T = await import("three/webgpu");
      if (signal.aborted) return;
      const canvas = document.createElement("canvas");
      canvas.setAttribute(
        "aria-label",
        "Orbit model with left and right arrows",
      );
      canvas.tabIndex = play && data.orbit ? 0 : -1;
      const renderer = new T.WebGPURenderer({
        canvas,
        antialias: true,
        forceWebGL: data.renderer === "webgl" || !navigator.gpu,
      });
      const world = new T.Scene(),
        camera = new T.PerspectiveCamera(36, 1, 0.05, 100);
      const meshes: InstanceType<typeof T.Mesh>[] = [];
      const resize = new ResizeObserver(schedule);
      free = () => {
        resize.disconnect();
        canvas.remove();
        for (const m of meshes) {
          m.geometry.dispose();
          const materials = Array.isArray(m.material)
            ? m.material
            : [m.material];
          materials.forEach((x) => x.dispose());
        }
        void Promise.resolve(renderer.dispose()).catch(() => {});
      };
      await renderer.init();
      if (signal.aborted) {
        free();
        return;
      }
      world.background = new T.Color(data.background);
      const key = new T.DirectionalLight(data.light.color, data.light.key);
      key.position.set(-4, 6, 5);
      const rim = new T.DirectionalLight(0xffe5bf, 2);
      rim.position.set(4, 3, -5);
      world.add(
        key,
        rim,
        new T.HemisphereLight(0xfff6ed, 0xbbafad, data.light.fill),
      );
      for (const [id, item] of Object.entries(data.objects)) {
        let geo;
        switch (item.kind) {
          case "cylinder":
            geo = new T.CylinderGeometry(0.5, 0.5, 1, 64);
            break;
          case "sphere":
            geo = new T.SphereGeometry(0.5, 56, 32);
            break;
          case "torus":
            geo = new T.TorusGeometry(0.42, 0.08, 16, 64);
            break;
          case "box":
            geo = new T.BoxGeometry();
            break;
          case "glb": {
            const res = await fetch(base + assets[item.asset!], {
              signal,
              redirect: "error",
            });
            if (!res.ok) throw Error("Model unavailable");
            const mesh = geometry(new Uint8Array(await res.arrayBuffer()));
            geo = new T.BufferGeometry();
            geo.setAttribute(
              "position",
              new T.BufferAttribute(mesh.positions, 3),
            );
            if (mesh.indices.length) geo.setIndex(mesh.indices);
            geo.computeVertexNormals();
            geo.center();
            break;
          }
        }
        const m = new T.Mesh(
          geo,
          new T.MeshStandardMaterial({
            color: item.color,
            roughness: item.roughness,
            metalness: item.metal,
          }),
        );
        m.name = id;
        m.position.set(...item.position);
        m.scale.set(...item.scale);
        const [x, y, z] = item.rotation.map(T.MathUtils.degToRad);
        m.rotation.set(x, y, z);
        meshes.push(m);
        world.add(m);
      }
      if (signal.aborted) {
        free();
        return;
      }
      const shadow = new T.Mesh(
        new T.CircleGeometry(1.25, 72),
        new T.MeshBasicMaterial({
          transparent: true,
          opacity: 0.09,
          color: 0x382613,
        }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = -1.36;
      world.add(shadow);
      meshes.push(shadow);
      let yaw = data.camera.yaw,
        tilt = data.camera.elevation,
        last = 0,
        drag: { x: number; y: number; yaw: number } | undefined;
      const ray = new T.Raycaster();
      canvas.onclick = (e) => {
        if (play) e.stopPropagation();
      };
      canvas.onpointerdown = (e) => {
        canvas.setPointerCapture(e.pointerId);
        drag = { x: e.clientX, y: e.clientY, yaw };
      };
      canvas.onpointermove = (e) => {
        if (drag && data.orbit) {
          yaw = drag.yaw - (e.clientX - drag.x) * 0.012;
          schedule();
        }
      };
      canvas.onpointercancel = () => {
        drag = undefined;
      };
      canvas.onpointerup = (e) => {
        const down = drag;
        drag = undefined;
        if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6)
          return;
        const r = canvas.getBoundingClientRect();
        ray.setFromCamera(
          new T.Vector2(
            ((e.clientX - r.left) / r.width) * 2 - 1,
            1 - ((e.clientY - r.top) / r.height) * 2,
          ),
          camera,
        );
        const id = ray.intersectObjects(meshes)[0]?.object.name;
        if (!id) {
          if (play && latest.current.defaultTo)
            latest.current.go(latest.current.defaultTo);
          return;
        }
        if (!play) latest.current.select(id);
        else {
          const marker = Object.values(data.markers).find(
            (m) => m.object === id,
          );
          if (marker) latest.current.go(marker.to);
          else if (latest.current.defaultTo)
            latest.current.go(latest.current.defaultTo);
        }
      };
      canvas.onkeydown = (e) => {
        if (data.orbit && e.key.startsWith("Arrow")) {
          e.preventDefault();
          yaw +=
            (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0) *
            0.18;
          tilt = Math.min(
            1.3,
            Math.max(
              -1.3,
              tilt +
                (e.key === "ArrowUp" ? 0.1 : e.key === "ArrowDown" ? -0.1 : 0),
            ),
          );
          schedule();
        }
      };
      let fitted = "",
        painted = false;
      render = () => {
        const w = el.clientWidth,
          h = el.clientHeight;
        if (!w || !h) return;
        if (fitted !== w + "/" + h) {
          renderer.setPixelRatio(
            Math.min(1.75, devicePixelRatio, 1600 / Math.max(w, h)),
          );
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          fitted = w + "/" + h;
        }
        const distance =
          data.camera.distance * Math.max(1, 1.05 / camera.aspect);
        camera.position.setFromSphericalCoords(
          distance,
          Math.PI / 2 - tilt,
          yaw,
        );
        camera.lookAt(0, 0, 0);
        const t = performance.now(),
          dt = Math.min(0.035, (t - last) / 1000);
        last = t;
        if (play && !media.matches && !latest.current.paused && !drag) {
          for (const mesh of meshes) {
            const spin = data.objects[mesh.name]?.spin;
            if (spin) mesh.rotation.y += spin * dt;
          }
        }
        renderer.render(world, camera);
        if (!painted) {
          painted = true;
          el.prepend(canvas);
          show("isWebGPUBackend" in renderer.backend ? "WebGPU" : "WebGL");
        }
        if (
          play &&
          !media.matches &&
          !latest.current.paused &&
          Object.values(data.objects).some((o) => o.spin)
        )
          schedule();
      };
      resize.observe(el);
      media.addEventListener("change", schedule, { signal });
      document.addEventListener("visibilitychange", schedule, { signal });
      el.addEventListener("resume", schedule, { signal });
      schedule();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) return;
      if (!started) {
        started = true;
        void mount().catch(() => {
          free();
          if (!signal.aborted) show("Poster");
        });
      } else schedule();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      abort.abort();
      cancelAnimationFrame(raf);
      free();
    };
  }, [signature, play, thumbnail, base]);
  useEffect(() => {
    if (!props.paused) root.current?.dispatchEvent(new Event("resume"));
  }, [props.paused]);
  return (
    <div
      className="scene-box"
      ref={root}
      data-renderer={engine}
      style={{ background: data.background }}
    >
      {engine === "Poster" &&
        (data.poster ? (
          <img alt="" src={base + assets[data.poster]} />
        ) : (
          <svg viewBox="-2 -2 4 4" aria-hidden="true">
            {Object.entries(data.objects).map(([id, o]) => (
              <ellipse
                key={id}
                cx={o.position[0]}
                cy={-o.position[1]}
                rx={o.scale[0] / 2}
                ry={o.scale[1] / 2}
                fill={o.color}
              />
            ))}
          </svg>
        ))}
      {!thumbnail && <small className="engine">{engine}</small>}
      {Object.entries(data.markers).map(([k, m], i) => (
        <button
          key={k}
          className="marker"
          type="button"
          style={{ bottom: 16 + i * 48 }}
          onClick={(e) => {
            e.stopPropagation();
            if (play) props.go(m.to);
            else props.select(m.object);
          }}
        >
          {m.label} ↗
        </button>
      ))}
    </div>
  );
}
