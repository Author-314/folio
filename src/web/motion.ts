import { blood } from "../shared/blood";
import { useLayoutEffect, useRef } from "react";
import type { Timeline } from "../shared/design";

export const preset = (type: string) => blood<Timeline>("preset", [type]);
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
      const plan = blood("motion", [m, play, scrub]);
      let active: Animation | undefined;
      function run() {
        if (play && media.matches) return;
        if (active) {
          active.cancel();
          animations.delete(active);
        }
        active = el.animate(plan.frames, plan.options);
        animations.add(active);
        if (stopped.current) active.pause();
        if (!play) {
          active.pause();
          active.currentTime = plan.time;
        }
      }
      if (!play || plan.trigger === "entry") run();
      else if (plan.trigger === "viewport") {
        const observer = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) run();
            else active?.pause();
        });
        observer.observe(el);
        observers.push(observer);
      } else
        for (const event of plan.trigger === "click"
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
