import { useLayoutEffect, useRef } from "react";
import type { Frame, Timeline } from "../shared/design";

const rest = { x: 0, y: 0, rotate: 0, opacity: 1, scale: 1 };
export function preset(type: string): Timeline {
  return {
    trigger: "entry",
    duration: 600,
    delay: 0,
    easing: "ease-out",
    loop: false,
    from: {
      ...rest,
      opacity: 0,
      y: type === "Rise" ? 32 : 0,
      scale: type === "Zoom" ? 0.85 : 1,
    },
    to: rest,
  };
}
const frame = (f: Frame) => ({
  opacity: f.opacity,
  transform:
    "translate(" +
    f.x +
    "px," +
    f.y +
    "px) rotate(" +
    f.rotate +
    "deg) scale(" +
    f.scale +
    ")",
});
export function useMotion(
  host: ShadowRoot | undefined,
  timelines: Record<string, Timeline> | undefined,
  screen: string,
  play: boolean,
  paused: boolean,
  scrub?: number,
) {
  const stopped = useRef(paused);
  stopped.current = paused;
  const config = JSON.stringify(timelines);
  useLayoutEffect(() => {
    if (!host || !timelines || (!play && scrub === undefined)) return;
    const cleanup = new AbortController();
    const animations = new Set<Animation>();
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      for (const a of animations) a.cancel();
      animations.clear();
    };
    media.addEventListener("change", stop, { signal: cleanup.signal });
    const observers: IntersectionObserver[] = [];
    for (const el of host.querySelectorAll<HTMLElement>("[data-motion]")) {
      const m = timelines[el.dataset.motion!];
      if (!m || (!play && !el.matches("[data-active=true],main"))) continue;
      let active: Animation | undefined;
      function run() {
        if (play && media.matches) return;
        if (active) {
          active.cancel();
          animations.delete(active);
        }
        active = el.animate([frame(m.from), frame(m.to)], {
          duration: m.duration,
          delay: play ? m.delay : 0,
          easing: m.easing,
          fill: "both",
          iterations: play && m.loop ? Infinity : 1,
          direction: m.loop ? "alternate" : "normal",
        });
        animations.add(active);
        if (stopped.current) active.pause();
        if (!play) {
          active.pause();
          active.currentTime = m.duration * scrub!;
        }
      }
      if (!play || m.trigger === "entry") run();
      else if (m.trigger === "viewport") {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) run();
            else active?.pause();
        });
        observer.observe(el);
        observers.push(observer);
      } else
        for (const event of m.trigger === "click"
          ? ["click"]
          : ["pointerenter", "focusin", "touchstart"])
          el.addEventListener(event, run, { signal: cleanup.signal });
    }
    return () => {
      stop();
      cleanup.abort();
      observers.forEach((o) => o.disconnect());
    };
  }, [host, config, screen, play, scrub]);
  useLayoutEffect(() => {
    if (!play || !host) return;
    for (const a of host
      .querySelector("main")
      ?.getAnimations({ subtree: true }) ?? [])
      if (paused) a.pause();
      else if (a.playState === "paused") a.play();
  }, [host, paused, play, config]);
}
