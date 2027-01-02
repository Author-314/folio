import React, { useState, useEffect } from "react";
import { Radio, ChevronDown } from "lucide-react";
import { api } from "./api";
import type { ExternalFeed } from "../server/external";

export function ExternalActivity() {
  const [feed, update] = useState<ExternalFeed>({
    status: "unavailable",
    events: [],
  });
  useEffect(() => {
    const controller = new AbortController();
    let timer: number, version: string | undefined;
    async function poll() {
      try {
        if (document.hidden) return;
        const next = await api(
          "external",
          undefined,
          controller.signal,
          version,
        );
        if (!controller.signal.aborted) {
          fail((message) => (message.startsWith("Cannot read") ? "" : message));
          if (next) {
            version = next.version;
            update(next);
          }
        }
      } catch {
        if (!controller.signal.aborted)
          fail("Cannot read Codex activity. Retrying…");
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(poll, 750);
      }
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  const [expanded, toggle] = useState(false),
    [saving, lock] = useState(false),
    [error, fail] = useState("");
  const paused = feed.status === "paused";
  const latest = feed.events[0];
  return (
    <section className="codex-feed" aria-label="External Codex activity">
      <button
        aria-expanded={expanded}
        aria-controls="external-events"
        onClick={() => toggle(!expanded)}
      >
        <Radio />
        <b>Codex</b>
        <span className="feed-state">
          {paused
            ? "Paused"
            : feed.status === "unavailable"
              ? "Waiting for sessions"
              : "Listening"}
        </span>
        <span className="feed-latest" role="status">
          {latest
            ? latest.workspace + "  /  " + latest.text
            : paused
              ? "Tracking is off"
              : "Tasks started in Codex appear here"}
        </span>
        {latest && <time>{new Date(latest.time).toLocaleTimeString()}</time>}
        <ChevronDown />
      </button>
      <div id="external-events" hidden={!expanded}>
        <div className="row">
          <span>
            Local Codex sessions · All workspaces · Last 60 events in memory
          </span>
          <span className="spacer" />
          <button
            className="soft"
            disabled={saving}
            onClick={async () => {
              lock(true);
              try {
                update(await api("external", { enabled: paused }));
                fail("");
              } catch {
                fail("Could not update tracking.");
              } finally {
                lock(false);
              }
            }}
          >
            {paused ? "Resume tracking" : "Pause and clear"}
          </button>
        </div>
        {error && <span role="alert">{error}</span>}
        <ol tabIndex={0} aria-label="Codex session events">
          {feed.events.map(({ time, workspace, text }, i) => (
            <li key={time + "-" + i}>
              <time>{new Date(time).toLocaleTimeString()}</time>
              <span>{workspace}</span>
              <strong>{text}</strong>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
