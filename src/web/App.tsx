import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Monitor,
  Smartphone,
  PanelRight,
  Check,
  Copy,
  MessageSquare,
  ChevronDown,
  GitBranch,
  Play,
  MousePointer2,
  X,
  Box,
  Save,
  FileText,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { preview, patch, rebase } from "./draft";
import { pointer } from "../shared/design";
import {
  api,
  design,
  read,
  ApiError,
  type Review as Read,
  type Session,
} from "./api";
import { Preview } from "./Preview";
import { Inspector } from "./Inspector";
import { Feedback } from "./Feedback";
import "@fontsource-variable/dm-sans";
import "./style.css";
const brand = (
  <strong className="brand">
    <i />
    Folio
  </strong>
);
function CopyButton({ value }: { value: string }) {
  const [copied, set] = useState(false);
  return (
    <button
      className="soft"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        set(true);
        setTimeout(() => set(false), 1800);
      }}
    >
      <Copy />
      {copied ? "Copied" : "Copy instructions"}
    </button>
  );
}

function App() {
  const [session, setSession] = useState<Session>(),
    [login, setLogin] = useState(false),
    [error, fail] = useState(""),
    [id, choose] = useState(""),
    [base, load] = useState<Read>(),
    [edits, edit] = useState<Record<string, unknown>>({}),
    [conflict, setConflict] = useState(0);
  const [v, pick] = useState("a"),
    [screen, setScreen] = useState("home"),
    [layer, setLayer] = useState(""),
    [mobile, phone] = useState(false),
    [zoom, scale] = useState(100),
    [play, test] = useState(false),
    [panel, open] = useState(true),
    [modal, show] = useState(""),
    [brief, write] = useState(
      "Create two responsive homepage concepts for Alpine, a weekend hiking club. Link the main call to action to /signup.",
    ),
    [busy, lock] = useState(false);
  const epoch = useRef(0);
  const dirty = !!Object.keys(edits).length;

  useEffect(() => {
    if (login || busy) return;
    let alive = true;
    let timer: number;
    async function refresh() {
      const ticket = epoch.current;
      try {
        const s = (await api("session")) as Session;
        if (!alive) return;
        setSession(s);
        setLogin(false);
        if (!id && s.designs.length) {
          choose(s.designs[0].id);
          return;
        }
        if (!id || busy) return;
        const latest = await read(id);
        if (!alive || epoch.current !== ticket) return;
        if (dirty && base && base.design.rev !== latest.design.rev)
          setConflict(latest.design.rev);
        else load(latest);
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.code === "UNAUTHORIZED") setLogin(true);
        else fail(e instanceof Error ? e.message : "Request failed.");
      } finally {
        if (alive) timer = window.setTimeout(refresh, 3500);
      }
    }
    void refresh();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, login, dirty, busy]);
  if (login)
    return (
      <form
        className="login"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("login", {
              key: String(new FormData(e.currentTarget).get("key")).trim(),
            });
            fail("");
            setLogin(false);
          } catch {
            fail("Check your reviewer key and try again.");
          }
        }}
      >
        {brand}
        <h1>Open your review board</h1>
        <p>Paste the key from your local reviewer.key file.</p>
        <input
          required
          type="password"
          name="key"
          aria-label="Reviewer key"
          autoComplete="current-password"
        />
        <button className="primary">Sign in</button>
        {error}
      </form>
    );
  if (!session) return <p>{error || "Opening Folio…"}</p>;
  const d = base && preview(base.design, edits);
  const variant =
      d && (Object.hasOwn(d.variants, v) ? v : Object.keys(d.variants)[0]),
    concept = d && variant ? d.variants[variant] : undefined;
  const current =
    concept &&
    (Object.hasOwn(concept.screens, screen)
      ? screen
      : Object.keys(concept.screens)[0]);
  const root = "/variants/" + variant + "/screens/" + current;
  const path =
    d && current && concept
      ? layer && pointer(d, layer)
        ? layer
        : root +
          "/nodes/" +
          (concept.screens[current].nodes.cta
            ? "cta"
            : concept.screens[current].root)
      : "";
  const approval = variant ? d?.approvals[variant] : undefined,
    build = variant ? d?.builds[variant] : undefined,
    task = base?.task?.variant === variant ? base?.task : undefined;
  const width = mobile ? 390 : 1440;
  function switchScreen(next: string) {
    setScreen(next);
    setLayer("");
    fail("");
  }
  async function save(approve = false) {
    if (!base || !d || !variant || busy) return;
    if (
      approve &&
      task?.status === "claimed" &&
      !confirm(
        "This supersedes the active claim. Confirm the writer has stopped and the checkout is safe.",
      )
    )
      return;
    epoch.current++;
    lock(true);
    fail("");
    try {
      const rev = dirty
        ? (
            await design({
              op: "patch",
              id,
              base: d.rev,
              ...patch(base.design, edits),
              key: crypto.randomUUID(),
            })
          ).rev
        : d.rev;
      if (approve)
        await design({
          op: "approve",
          id,
          variant,
          rev,
          mode: build ? "sync" : "build",
          key: crypto.randomUUID(),
        });
      const latest = await read(id);
      edit({});
      load(latest);
      setConflict(0);
    } catch (e) {
      if (e instanceof ApiError && e.code === "STALE_REVISION" && e.current)
        setConflict(e.current);
      else fail(e instanceof Error ? e.message : "Request failed.");
    } finally {
      lock(false);
    }
  }
  async function reconcile(keep: boolean) {
    if (!base || busy) return;
    if (
      keep &&
      !confirm(
        "Keep your edited fields over the latest values? Review the result before approving.",
      )
    )
      return;
    epoch.current++;
    lock(true);
    try {
      const next: Read = await read(id);
      edit(keep ? rebase(base.design, next.design, edits) : {});
      load(next);
      setConflict(0);
      fail("");
    } catch (error) {
      fail(error instanceof Error ? error.message : "Could not reload design.");
    } finally {
      lock(false);
    }
  }
  async function signOut() {
    if (dirty && !confirm("Discard unsaved edits and sign out?")) return;
    try {
      await api("logout", {});
      window.location.reload();
    } catch {
      fail("Sign out failed. Try again.");
    }
  }
  const last = session.agent?.lastSeen;
  const recent = last && Date.now() - Date.parse(last) < 120000;
  return (
    <>
      <header>
        {brand}
        <span className="slash">/</span>
        <label className="project">
          <select
            aria-label="Design"
            disabled={dirty || busy}
            value={id}
            onChange={(e) => {
              load(undefined);
              choose(e.target.value);
              setLayer("");
            }}
          >
            {session.designs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id === "alpine" ? "Alpine website" : s.id}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <div className="spacer" />
        <button aria-label="Brief" onClick={() => show("Design brief")}>
          <FileText />
          <span>Brief</span>
        </button>
        <button aria-label="Feedback" onClick={() => show("Product Feedback")}>
          <MessageSquare />
          <span>Feedback</span>
        </button>
        <button className="agent" onClick={() => show("Agent setup")}>
          <i
            className={recent ? "live" : ""}
            title={
              last
                ? "Last request " + new Date(last).toLocaleString()
                : "No MCP requests yet"
            }
          />
          {session.agent ? "Codex CLI" : "Connect agent"}
        </button>
        <button
          title="Sign out"
          aria-label="Sign out"
          disabled={busy}
          onClick={signOut}
        >
          <LogOut />
        </button>
      </header>
      {error && (
        <aside role="alert">
          {error}
          <button aria-label="Dismiss" onClick={() => fail("")}>
            <X />
          </button>
        </aside>
      )}
      {conflict > 0 && (
        <aside role="alert">
          Draft r{conflict} is newer. Your edits are still here.
          <button onClick={() => reconcile(true)}>Reapply edits</button>
          <button onClick={() => reconcile(false)}>Discard edits</button>
        </aside>
      )}
      {d && variant && concept && current ? (
        <div className={"workspace " + (panel ? "" : "closed")}>
          <section className="canvas">
            <nav>
              <div className="concepts">
                {Object.entries(d.variants).map(([key, item]) => (
                  <button
                    key={key}
                    aria-pressed={variant === key}
                    onClick={() => {
                      pick(key);
                      switchScreen(Object.keys(item.screens)[0]);
                      test(false);
                    }}
                  >
                    <div className="thumb" inert>
                      <Preview
                        d={d}
                        variant={key}
                        width={1440}
                        screen={Object.keys(item.screens)[0]}
                      />
                    </div>
                    <span>{item.name}</span>
                    {variant === key && <Check />}
                  </button>
                ))}
              </div>
              <div className="devices">
                <button
                  title="Desktop"
                  aria-label="Desktop"
                  aria-pressed={!mobile}
                  onClick={() => phone(false)}
                >
                  <Monitor />
                </button>
                <button
                  title="Mobile"
                  aria-label="Mobile"
                  aria-pressed={mobile}
                  onClick={() => phone(true)}
                >
                  <Smartphone />
                </button>
              </div>
              <button
                title="Toggle inspector"
                aria-label="Toggle inspector"
                onClick={() => open(!panel)}
              >
                <PanelRight />
              </button>
            </nav>
            <div className="stage">
              <div className="artboard" style={{ maxWidth: width }}>
                <div className="caption">
                  <span>
                    <Box />
                    {concept.name}
                  </span>
                  {Object.keys(concept.screens).length > 1 && (
                    <select
                      aria-label="Screen"
                      value={current}
                      onChange={(e) => switchScreen(e.target.value)}
                    >
                      {Object.entries(concept.screens).map(([k, s]) => (
                        <option key={k} value={k}>
                          {s.route}
                        </option>
                      ))}
                    </select>
                  )}
                  <small>
                    {width}px &nbsp;·&nbsp; {zoom}%
                  </small>
                </div>
                <Preview
                  d={d}
                  variant={variant}
                  screen={current}
                  width={width}
                  zoom={scale}
                  selected={!play ? path : undefined}
                  onSelect={(p) => {
                    setLayer(p);
                    open(true);
                  }}
                  play={play}
                  intent={(label) => {
                    const match = Object.entries(concept.screens).find(
                      ([, s]) => s.route === label,
                    );
                    if (match) switchScreen(match[0]);
                    else fail("Preview · " + label);
                  }}
                />
              </div>
            </div>
            <div className="mode">
              <button aria-pressed={!play} onClick={() => test(false)}>
                <MousePointer2 />
                Edit
              </button>
              <button aria-pressed={play} onClick={() => test(true)}>
                <Play />
                Preview
              </button>
            </div>
          </section>
          {panel && (
            <section className="inspector">
              <div className="heading">
                <h2>Inspector</h2>
                <div className="spacer" />
                {dirty && (
                  <button title="Reset edits" onClick={() => reconcile(false)}>
                    <RotateCcw />
                  </button>
                )}
                <button
                  disabled={!dirty || busy || !!conflict}
                  onClick={() => save()}
                >
                  <Save />
                  {dirty ? "Save draft" : "Saved"}
                </button>
              </div>
              <fieldset disabled={busy}>
                <Inspector
                  d={d}
                  root={root}
                  path={path}
                  select={setLayer}
                  width={width}
                  assets={session.assets}
                  error={fail}
                  uploading={lock}
                  update={(changes) => {
                    epoch.current++;
                    edit((old) => ({ ...old, ...changes }));
                  }}
                />
              </fieldset>
              <footer>
                <h3>
                  <GitBranch />
                  Implementation
                  <span className="spacer" />
                  <small className={"status " + task?.status}>
                    {task?.status ?? "Draft"}
                  </small>
                </h3>
                <div className="revs">
                  {[d.rev, approval?.rev, build?.rev].map((r, i) => (
                    <div key={i}>
                      {["Draft", "Approved", "Built"][i]}
                      <strong>{r ? "r" + r : "—"}</strong>
                    </div>
                  ))}
                </div>
                {task && (
                  <details open={task.status !== "completed"}>
                    <summary>
                      {task.claimant ?? "Waiting for Codex"}{" "}
                      {build?.ref.slice(0, 9)} · r{task.rev}
                    </summary>
                    {task.detail && (
                      <p>
                        {task.reason} · {task.detail}
                      </p>
                    )}
                    {build && (
                      <p>
                        {build.ref}
                        <br />
                        {build.checks.join(" · ")}
                      </p>
                    )}
                    {["queued", "claimed"].includes(task.status) && (
                      <CopyButton
                        value={
                          "Use folio design tasks for " +
                          id +
                          " and handoff " +
                          task.task +
                          " at r" +
                          task.rev +
                          ". Verify the authorized checkout and prior mapped diff. For sync fetch changes first. Preserve local edits. Recheck claim, test and commit, then record_build or report_failure."
                        }
                      />
                    )}
                  </details>
                )}
                {base?.chosen && base.chosen !== variant ? (
                  <p>Builds are pinned to {d.variants[base.chosen].name}.</p>
                ) : (
                  <button
                    className="primary"
                    disabled={busy || !!conflict}
                    onClick={() => save(true)}
                  >
                    <Check />
                    {build ? "Apply updates" : "Approve for build"}
                  </button>
                )}
              </footer>
            </section>
          )}
        </div>
      ) : (
        <div className="login">
          <h1>{id ? "Opening design…" : "Create your first concepts"}</h1>
          <button className="primary" onClick={() => show("Design brief")}>
            Prepare a brief
          </button>
        </div>
      )}
      {modal && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => show("")}
          onKeyDown={(e) => {
            if (e.key === "Escape") show("");
          }}
        >
          <div className="heading">
            <h2>{modal}</h2>
            <div className="spacer" />
            <button aria-label="Close" onClick={() => show("")} autoFocus>
              <X />
            </button>
          </div>
          {modal === "Product Feedback" ? (
            <Feedback session={session} />
          ) : modal === "Design brief" ? (
            <>
              <p>Copy this brief into your connected coding agent.</p>
              <textarea
                rows={6}
                value={brief}
                onChange={(e) => write(e.target.value)}
              />
              <CopyButton
                value={
                  brief +
                  " Use folio design describe and read. Create two distinct concepts with one patch in a new design on " +
                  session.repo +
                  ". Leave approval to me."
                }
              />
            </>
          ) : (
            <>
              <p>Authorized target · {session.label}</p>
              <p>
                Last MCP request ·{" "}
                {last ? new Date(last).toLocaleString() : "No requests yet"}
              </p>
              <p>
                From the workspace, load your agent key in PowerShell and
                register Folio. Start Codex in your authorized checkout with
                that environment.
              </p>
              <pre>
                {"$env:FOLIO_AGENT_TOKEN = (Get-Content .local/demo/agent.key -Raw).Trim()\ncodex mcp add folio --url " +
                  location.origin +
                  "/mcp --bearer-token-env-var FOLIO_AGENT_TOKEN"}
              </pre>
              <p>Ask Codex to call design with op tasks after approval.</p>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
