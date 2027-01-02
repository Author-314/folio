import React, { useEffect, useState } from "react";
import { ChevronUp, ListTree, Terminal, FileCode2 } from "lucide-react";
import type { ActivityEvent, Review, Session } from "./api";

function describe({ status, value, rev }: ActivityEvent) {
  const message = {
    draft: (value === "agent" ? "Agent" : "Reviewer") + " saved draft",
    queued: "Approved for build",
    claimed: "Agent claimed task",
    changed: "Changed " + value,
    testing: "Running " + value + " checks",
    passed: value + " checks passed",
    failed: value + " checks failed",
    completed: "Build recorded",
    blocked: "Agent reported a blocker",
    superseded: "Approval replaced",
    codex_started: "Codex started",
    codex_file: "File changed · " + value,
    codex_action: value,
    codex_finished: "Codex finished · " + value,
    codex_failed: value,
    codex_stopped: "Codex stopped",
  }[status];
  return status.startsWith("codex_") ? message : message + " · r" + rev;
}

export function RunSummary({ session, id }: { session: Session; id: string }) {
  const events =
    session.events?.filter(
      (e) => e.project === id && e.status.startsWith("codex_"),
    ) ?? [];
  const running = session.running === id;
  const latest = events[0];
  if (!latest && !running) return null;
  const start = events.findIndex((e) => e.status === "codex_started");
  const recent = start < 0 ? events : events.slice(0, start + 1);
  const files = recent.filter((e) => e.status === "codex_file");
  const note = session.summary?.id === id && session.summary.message;
  const tests = recent.find((e) => e.value?.startsWith("Tests "));
  return (
    <section className="run-summary" aria-label="Codex task">
      <div className="run-heading">
        <Terminal /> Codex <span className="spacer" />
        {running ? (
          <strong>● Live</strong>
        ) : (
          latest && <time>{new Date(latest.created).toLocaleString()}</time>
        )}
      </div>
      <h2>{latest ? describe(latest) : "Starting Codex…"}</h2>
      {note && <p tabIndex={0}>{note}</p>}
      {(files.length > 0 || tests) && (
        <div className="run-files">
          {files.map((e) => (
            <code key={e.seq}>
              <FileCode2 />
              {e.value}
            </code>
          ))}
          {tests && (
            <strong className={tests.value?.endsWith("failed") ? "error" : ""}>
              {tests.value}
            </strong>
          )}
        </div>
      )}
    </section>
  );
}

export function Activity({
  review,
  events = [],
  running = false,
  note,
}: {
  review: Review;
  events?: ActivityEvent[];
  running?: boolean;
  note?: string;
}) {
  const [expanded, toggle] = useState(false);
  useEffect(() => {
    if (running) toggle(true);
  }, [running]);
  const { design, task, chosen } = review;
  const build = chosen ? design.builds[chosen] : undefined;
  const rows = events.filter(
    (e) => e.project === design.id && (!e.task || e.task === task?.task),
  );
  const latest = rows[0];
  return (
    <section className="activity" aria-label="Agent activity">
      <div className="activity-bar">
        <button
          aria-label="Agent activity"
          aria-describedby="current-status latest revisions"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          <ListTree />
          Agent activity <ChevronUp />
        </button>
        <span id="current-status" className={"status " + task?.status}>
          {running ? "Codex live" : (task?.status ?? "Draft")}
        </span>
        <span id="latest" className="latest" role="status">
          {latest ? describe(latest) : "No recent activity"}
        </span>
        <span id="revisions" className="revs">
          {[design.rev, task?.rev, build?.rev].map((rev, i) => (
            <span key={i}>
              {["Draft", "Approved", "Implemented"][i]}{" "}
              <strong>{rev ? "r" + rev : "—"}</strong>
            </span>
          ))}
        </span>
      </div>
      {expanded && (
        <div className="history">
          <div className="receipt">
            <strong>
              {chosen
                ? design.variants[chosen].name
                : latest?.status.startsWith("codex_")
                  ? "Coding task"
                  : "Awaiting approval"}
            </strong>
            {note && <p tabIndex={0}>{note}</p>}
            {task && (
              <span>
                {task.claimant ?? "Waiting for agent"} · r{task.rev}
              </span>
            )}
            {task?.reason && (
              <span>
                {task.reason === "conflict"
                  ? "Checkout conflict"
                  : "Check failed"}
              </span>
            )}
            {build && (
              <span>
                Last build r{build.rev} · <code>{build.ref.slice(0, 9)}</code>
              </span>
            )}
            {build?.preview && (
              <a href={build.preview} target="_blank" rel="noreferrer">
                Open verified site ↗
              </a>
            )}
          </div>
          <ol aria-label="Recent updates" tabIndex={0}>
            {rows.map((e) => (
              <li
                key={e.seq}
                data-event={e.status}
                className={
                  e.status === "codex_action" && e.value?.endsWith("failed")
                    ? "error"
                    : ""
                }
              >
                <time
                  dateTime={e.created}
                  title={new Date(e.created).toLocaleString()}
                >
                  {new Date(e.created).toLocaleTimeString([], {
                    hour12: false,
                  })}
                </time>
                <span>
                  {e.status === "codex_file"
                    ? "Workspace"
                    : e.status.startsWith("codex_")
                      ? "Codex CLI"
                      : ["changed", "testing", "passed", "failed"].includes(
                            e.status,
                          )
                        ? "Agent report"
                        : "Integration"}
                </span>
                <b>{describe(e)}</b>
              </li>
            ))}
            {!rows.length && <li>No events yet</li>}
          </ol>
        </div>
      )}
    </section>
  );
}
