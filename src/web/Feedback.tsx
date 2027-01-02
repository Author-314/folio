import type { FeedbackQueue } from "../server/feedback";
import React, { useState, useEffect } from "react";
import { desktop, api, type Session } from "./api";
export function Feedback({ session }: { session: Session }) {
  const [data, set] = useState<FeedbackQueue>({
      reports: [],
      runs: [],
      proposals: [],
    }),
    [message, show] = useState("");
  const admin = session.role === "maintainer";
  async function act(params: { op: string; [key: string]: unknown }) {
    try {
      const result = await api("feedback", params);
      if (params.op === "brief") {
        await navigator.clipboard.writeText(result.brief);
        show("Approved brief copied.");
      } else if (params.op === "submit" || params.op === "source")
        show("Report saved.");
      else if (params.op !== "list") show("");
      if (admin)
        set(
          params.op === "list" ? result : await api("feedback", { op: "list" }),
        );
    } catch (e: any) {
      show(e.message);
    }
  }
  const waiting = data.runs.some((r) =>
    ["queued", "running"].includes(r.status),
  );
  useEffect(() => {
    if (admin) void act({ op: "list" });
  }, []);
  useEffect(() => {
    if (waiting) {
      const t = setInterval(() => act({ op: "list" }), 1200);
      return () => clearInterval(t);
    }
  }, [waiting]);
  return (
    <div className="feedback">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          void act({
            op: "submit",
            body: new FormData(form).get("body"),
            consent: true,
          });
        }}
      >
        <textarea
          required
          name="body"
          placeholder="What slowed you down? Leave personal details out."
        />
        <label>
          <input type="checkbox" required /> Include my report in local research
        </label>
        <button className="soft">Submit report</button>
      </form>
      <output>{message}</output>
      {admin && (
        <>
          <details>
            <summary>
              Public Paper evidence · {data.reports.length} reports
            </summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void act({
                  op: "source",
                  body: f.get("body"),
                  url: f.get("url"),
                  date: f.get("date"),
                  verification: f.get("verification"),
                  available: !f.has("missing"),
                });
              }}
            >
              <input
                required
                name="url"
                type="url"
                placeholder="HTTPS source URL"
              />
              <input type="date" name="date" />
              <textarea
                required
                name="body"
                placeholder="Public excerpt or reason unavailable"
              />
              <textarea
                name="verification"
                placeholder="Current documentation link or reproduction evidence"
              />
              <label>
                <input type="checkbox" name="missing" /> Source unavailable
              </label>
              <button>Save evidence</button>
            </form>
            {data.reports.map((r) => (
              <p key={r.report}>
                #{r.report} · {r.kind} ·{" "}
                {r.available ? "Available" : "Unavailable"} · {r.body}
              </p>
            ))}
          </details>
          <h3>Feedback Research Agent</h3>
          <p>
            {!desktop && "Sample runs use synthetic reports only. "}Local
            grouping and Ollama use available public excerpts and opted-in
            reports.
          </p>
          <div className="row">
            {(desktop
              ? ["local", "ollama"]
              : ["sample", "local", "ollama"]
            ).map((adapter) => (
              <button
                className="soft"
                key={adapter}
                disabled={waiting}
                onClick={() => act({ op: "run", adapter })}
              >
                {adapter === "local"
                  ? "Group locally"
                  : !desktop && adapter === "sample"
                    ? "Run sample"
                    : "Run Ollama"}
              </button>
            ))}
          </div>
          {data.runs.slice(0, 3).map((r) => (
            <div key={r.run}>
              Run {r.run} · {r.adapter} · {r.status} {r.error}{" "}
              {r.status === "failed" && (
                <button onClick={() => act({ op: "run", adapter: r.adapter })}>
                  Retry
                </button>
              )}
            </div>
          ))}
          {data.proposals.map((p) => (
            <article key={p.version}>
              <strong>
                v{p.version} ·{" "}
                {!desktop && p.adapter === "sample"
                  ? "Synthetic sample"
                  : p.adapter}{" "}
                · {p.classification}
              </strong>
              <h3>{p.job}</h3>
              <p>{p.friction}</p>
              <details>
                <summary>
                  {p.sources.length} reports · Impact {p.impact}/5 · Effort{" "}
                  {p.effort}/5
                </summary>
                <p>{p.confidence}</p>
                {p.evidence.map((r) => (
                  <p key={r.report}>
                    #{r.report} · {r.kind} {r.date} {r.url} — {r.body}{" "}
                    {r.verification}
                  </p>
                ))}
              </details>
              <p>{p.behavior}</p>
              <p>{p.criterion}</p>
              {!p.approved ? (
                <button
                  className="primary"
                  onClick={() => act({ op: "approve", version: p.version })}
                >
                  Approve proposal v{p.version}
                </button>
              ) : (
                <>
                  <button
                    onClick={() => act({ op: "brief", version: p.version })}
                  >
                    Copy approved brief
                  </button>
                  {p.ref ? (
                    <p>
                      Verified · {p.ref} · {p.checks}
                    </p>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        void act({
                          op: "link",
                          version: p.version,
                          ref: f.get("ref"),
                          checks: f.get("checks"),
                        });
                      }}
                    >
                      <input
                        name="ref"
                        placeholder="Commit SHA or PR URL"
                        required
                      />
                      <input
                        name="checks"
                        placeholder="Verification evidence"
                        required
                      />
                      <button>Link change</button>
                    </form>
                  )}
                </>
              )}
            </article>
          ))}
        </>
      )}
    </div>
  );
}
