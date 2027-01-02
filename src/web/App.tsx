import { blood } from "../shared/blood";
import React, { useEffect, useEffectEvent, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Folder,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Pause,
  Monitor,
  Smartphone,
  PanelRight,
  Check,
  Copy,
  MessageSquare,
  ChevronDown,
  GitBranch,
  Play,
  Square,
  MousePointer2,
  X,
  Box,
  Save,
  FileText,
  LogOut,
  RotateCcw,
  LayoutDashboard,
  Frame,
} from "lucide-react";
import { Canvas } from "./Canvas";
import { Activity, RunSummary } from "./Activity";
import { RunCodex } from "./RunCodex";
import { ExternalActivity } from "./ExternalActivity";
import { Projects, Pages } from "./Projects";
import { start, resolvePage } from "../shared/flow";
import { type Target, type Rect } from "../shared/design";
import { mergeEdits, preview, rebase } from "./draft";

import {
  api,
  desktop,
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
import "@fontsource-variable/cormorant-garamond";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/manrope";
import "./style.css";
const brand = (
  <strong className="brand">
    <i />
    Whichrev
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

function AgentSetup() {
  const [provider, set] = useState("codex"),
    [entry, load] = useState<{ command: string; args: string[] }>(),
    [message, report] = useState(""),
    [saving, lock] = useState(false);
  useEffect(() => {
    api("agents")
      .then(load)
      .catch(() => report("A maintainer session is required."));
  }, []);
  const prompt =
    "Use folio MCP design tasks. Plan eligible batch items together in this session, within my scope. Verify the checkout, handoff, implement all connected screens, report changed files and checks with progress, test, commit and record_build one task at a time. Otherwise use describe focus pages, get my brief and draft a canvas with named, linked screens. Choose appropriate sizes and positions. Wait for my approval. Never request reviewer credentials.";
  const config = entry
    ? JSON.stringify({ mcpServers: { folio: entry } }, null, 2)
    : "";
  return (
    <div className="agent-setup">
      <label>
        AI agent
        <select
          value={provider}
          disabled={saving}
          onChange={(e) => {
            set(e.target.value);
            report("");
          }}
        >
          <option value="codex">Codex</option>
          <option value="gemini">Gemini CLI</option>
          <option value="antigravity">Antigravity</option>
          <option value="claude">Claude Code</option>
          <option value="manual">Manual installation</option>
        </select>
      </label>
      {provider === "manual" ? (
        <>
          <p>
            Merge this entry into your client's MCP settings. For Codex, use the
            TOML form below.
          </p>
          {entry && (
            <>
              <pre>{config}</pre>
              <CopyButton value={config} />
              <pre>
                {"[mcp_servers.folio]\ncommand = " +
                  JSON.stringify(entry.command) +
                  "\nargs = " +
                  JSON.stringify(entry.args)}
              </pre>
            </>
          )}
        </>
      ) : (
        <>
          <p>
            Register Whichrev as folio for this Windows user. This agent can
            read and edit designs and claim approved work. Only reviewers can
            approve. Close the client before setup.
          </p>
          <button
            className="primary"
            disabled={saving || !entry}
            onClick={async () => {
              lock(true);
              try {
                const result = await api("agents", { provider });
                report(
                  (result.changed ? "Configured. " : "Already configured. ") +
                    result.path +
                    " · Restart the client, allow folio, then paste the prompt.",
                );
              } catch (e) {
                report(
                  e instanceof Error
                    ? e.message
                    : "Setup failed. Try manual installation.",
                );
              } finally {
                lock(false);
              }
            }}
          >
            {saving ? "Configuring…" : "Connect agent"}
          </button>
        </>
      )}
      <div role="status">{message}</div>
      <details>
        <summary>One-prompt workflow</summary>
        <p>{prompt}</p>
      </details>
      <CopyButton value={prompt} />
    </div>
  );
}

function App() {
  const [session, setSession] = useState<Session>(),
    [login, setLogin] = useState(false),
    [offline, setOffline] = useState(false),
    [error, fail] = useState(""),
    [id, choose] = useState(""),
    [base, load] = useState<Read>(),
    [pending, defer] = useState<Read>(),
    [edits, edit] = useState<Record<string, unknown>>({}),
    [conflict, setConflict] = useState(0);
  const [v, pick] = useState("a"),
    [screen, setScreen] = useState(""),
    [layer, setLayer] = useState(""),
    [device, phone] = useState<"native" | "mobile" | "desktop">("native"),
    [overview, board] = useState<boolean>(),
    [zoom, scale] = useState(100),
    [play, test] = useState(false),
    [panel, open] = useState(true),
    [modal, show] = useState(""),
    [brief, write] = useState(""),
    [busy, lock] = useState(false);
  const [history, travel] = useState<string[]>([]),
    [playSession, restart] = useState(0),
    [cursor, seek] = useState(0),
    [paused, pause] = useState(false),
    [target, setTarget] = useState<Target>("root"),
    [draw, drawing] = useState(""),
    [scrub, setScrub] = useState<number>(),
    [pickObject, selectObject] = useState("");
  const epoch = useRef(0);
  const dirty = !!Object.keys(edits).length;
  useEffect(() => {
    if (desktop)
      Object.assign(window, {
        whichrevBusy: !!session?.running || dirty || busy,
      });
  }, [session?.running, dirty, busy]);

  const receive = useEffectEvent(async (s: Session, signal: AbortSignal) => {
    setSession(s);
    const lastProject = "folio.project." + s.repo + "." + s.actor;
    if (!id) {
      const stored = sessionStorage.getItem(lastProject);
      if (s.designs.length)
        choose(s.designs.find((p) => p.id === stored)?.id ?? s.designs[0].id);
      return;
    }
    sessionStorage.setItem(lastProject, id);
    const head = s.designs.find((p) => p.id === id);
    if (!blood("refresh", [pending ?? base, head])) return;
    const ticket = epoch.current;
    const next = await read(id, signal);
    if (signal.aborted || ticket !== epoch.current) return false;
    if (base && dirty && next.design.rev !== base.design.rev) {
      defer(next);
      setConflict(next.design.rev);
    } else {
      load(next);
      defer(undefined);
      setConflict(0);
    }
  });
  useEffect(() => {
    if (login || busy) return;
    let request: AbortController;
    let version: string | undefined;
    let expires = 0;
    let timer: number;
    async function refresh() {
      if (document.hidden) return;
      const controller = (request = new AbortController());
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(6000),
      ]);
      try {
        const s = await api(
          id ? "session/" + encodeURIComponent(id) : "session",
          undefined,
          signal,
          Date.now() < expires ? version : undefined,
        );
        if (s && !signal.aborted && (await receive(s, signal)) !== false) {
          version = s.version;
          const until = Date.parse(s.agent?.lastSeen) + 120000;
          expires = until > Date.now() ? until : Infinity;
        }
        if (!signal.aborted) setOffline(false);
      } catch (e) {
        if (controller.signal.aborted) return;
        if (!desktop && e instanceof ApiError && e.code === "UNAUTHORIZED")
          setLogin(true);
        else setOffline(true);
      } finally {
        if (!controller.signal.aborted)
          timer = window.setTimeout(refresh, 1000);
      }
    }
    function stop() {
      request?.abort();
      clearTimeout(timer);
    }
    const visibility = () => (document.hidden ? stop() : void refresh());
    document.addEventListener("visibilitychange", visibility);
    void refresh();
    return () => {
      stop();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [id, login, busy]);
  if (!desktop && login)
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
  if (!session)
    return (
      <p>
        {offline ? "Board unavailable. Reconnecting…" : "Opening Whichrev…"}
      </p>
    );
  const d = base && preview(base.design, edits);
  const { variant, concept, current, root, path } = blood<{
    variant?: string;
    concept?: import("../shared/design").Variant;
    current?: string;
    root: string;
    path: string;
  }>("focus", [d, v, screen, layer]);
  const build = variant ? d?.builds[variant] : undefined,
    task = base?.task?.variant === variant ? base?.task : undefined;
  const frame = current ? concept?.screens[current]?.frame : undefined;
  const frameKey = variant && current ? variant + "/" + current : "";
  const width =
    device === "mobile"
      ? 390
      : device === "desktop"
        ? 1440
        : (frame?.w ?? 1440);
  const framed =
    d?.v === 2 &&
    Object.values(d.variants).some((v) =>
      Object.values(v.screens).some((s) => s.frame),
    );
  function switchScreen(next: string) {
    setScreen(next);
    drawing("");
    setScrub(undefined);
    selectObject("");
    setLayer("");
    fail("");
  }
  function visit(id: string, reset = false) {
    const next = blood<string[]>("visit", [history, cursor, id, reset]);
    travel(next);
    seek(next.length - 1);
    switchScreen(id);
    document.querySelector(".stage")?.scrollTo(0, 0);
  }
  function launch(id: string) {
    restart((s) => s + 1);
    test(true);
    pause(false);
    visit(id, true);
  }
  function openProject(id: string) {
    defer(undefined);
    setConflict(0);
    board(undefined);
    phone("native");
    show("");
    test(false);
    switchScreen("");
    setTarget("root");
    pick("");
    if (id !== base?.design.id) load(undefined);
    choose(id);
  }
  async function structure(values: Record<string, unknown>, next?: string) {
    if (!base || busy || dirty) return false;
    lock(true);
    epoch.current++;
    try {
      await design(
        blood("patchRequest", [id, base.design.rev, { set: values }]),
      );
      load(await read(id));
      show("");
      if (next) switchScreen(next);
      else setLayer("");
      fail("");
      return true;
    } catch (e) {
      show("");
      fail(String(e));
      return false;
    } finally {
      lock(false);
    }
  }
  const update = (changes: Record<string, unknown>) => {
    epoch.current++;
    edit((old) => mergeEdits(old, changes));
  };
  async function save(approve = false) {
    const plan = blood("save", [base, edits, variant, approve, target, busy]);
    if (!plan) return;
    if (
      plan.confirm &&
      !confirm(
        "This supersedes the active claim. Confirm the writer has stopped and the checkout is safe.",
      )
    )
      return;
    epoch.current++;
    lock(true);
    fail("");
    try {
      const rev = plan.patch ? (await design(plan.patch)).rev : plan.rev;
      if (plan.approval) await design({ ...plan.approval, rev });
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
      defer(undefined);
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
        <button
          title="Projects"
          aria-label="Projects"
          disabled={dirty || busy}
          onClick={() => show("Projects")}
        >
          <Folder />
          <span>Projects</span>
        </button>
        <label className="project">
          <select
            aria-label="Design"
            disabled={dirty || busy}
            value={id}
            onChange={(e) => openProject(e.target.value)}
          >
            {session.designs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name ?? s.id}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <div className="spacer" />
        {desktop && id && (
          <button aria-label="Figma" onClick={() => show("Figma")}>
            Figma
          </button>
        )}
        <button aria-label="Brief" onClick={() => show("Design brief")}>
          <FileText />
          <span>Brief</span>
        </button>
        <button aria-label="Feedback" onClick={() => show("Product Feedback")}>
          <MessageSquare />
          <span>Feedback</span>
        </button>
        <button
          className="agent"
          aria-label="Agent setup"
          onClick={() => show("Agent setup")}
        >
          <i
            className={recent ? "live" : ""}
            title={
              last
                ? "Last request " + new Date(last).toLocaleString()
                : "No MCP requests yet"
            }
          />
          {recent ? "Agent active" : "Connect agent"}
        </button>
        {desktop ? (
          <button
            className="primary run-codex"
            disabled={!session.running && (busy || dirty)}
            onClick={async () => {
              if (!session.running) return show("Run Codex");
              if (session.running !== id && !dirty && !busy)
                return openProject(session.running);
              if (
                !confirm("Stop Codex? Changes already made will stay on disk.")
              )
                return;
              try {
                await api("stop", {});
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            {session.running ? <Square /> : <Play />}
            {session.running
              ? session.running === id || dirty || busy
                ? "Stop Codex"
                : "View Codex"
              : "Run Codex"}
          </button>
        ) : (
          <button
            title="Sign out"
            aria-label="Sign out"
            disabled={busy}
            onClick={signOut}
          >
            <LogOut />
          </button>
        )}
      </header>
      {desktop && <ExternalActivity />}
      {offline && (
        <aside role="status">
          Connection lost. Retrying… Last known activity shown.
        </aside>
      )}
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
      {d?.v === 2 && !play && (!current || (overview ?? framed)) ? (
        <Canvas
          key={id}
          d={d}
          busy={busy}
          selected={variant + "/" + current}
          choose={(key, page, mode) => {
            pick(key);
            switchScreen(page);
            phone("native");
            if (mode === "edit") board(false);
            if (mode === "play") launch(page);
          }}
          apply={structure}
        >
          {desktop && <RunSummary id={id} session={session} />}
        </Canvas>
      ) : d && variant && concept && current ? (
        <div className={"workspace " + (panel ? "" : "closed")}>
          <section className="canvas">
            <nav>
              {d.v === 2 && (
                <button
                  aria-label="Canvas"
                  title="All frames"
                  disabled={busy || dirty}
                  onClick={() => {
                    test(false);
                    board(true);
                    drawing("");
                  }}
                >
                  <LayoutDashboard />
                  <span>Canvas</span>
                </button>
              )}
              <div className="concepts">
                {Object.entries(d.variants).map(([key, item]) => (
                  <button
                    key={key}
                    aria-pressed={variant === key}
                    onClick={() => {
                      pick(key);
                      switchScreen(start(item));
                      test(false);
                    }}
                  >
                    <div className="thumb" inert>
                      <Preview
                        d={d}
                        variant={key}
                        width={item.screens[start(item)].frame?.w ?? 1440}
                        screen={start(item)}
                      />
                    </div>
                    <span>{item.name}</span>
                    {variant === key && <Check />}
                  </button>
                ))}
              </div>
              <div className="devices">
                {frame && (
                  <button
                    title="Frame size"
                    aria-label="Frame size"
                    aria-pressed={device === "native"}
                    onClick={() => phone("native")}
                  >
                    <Frame />
                  </button>
                )}
                <button
                  title="Desktop"
                  aria-label="Desktop"
                  aria-pressed={
                    device === "desktop" || (!frame && device === "native")
                  }
                  onClick={() => phone("desktop")}
                >
                  <Monitor />
                </button>
                <button
                  title="Mobile"
                  aria-label="Mobile"
                  aria-pressed={device === "mobile"}
                  onClick={() => phone("mobile")}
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
            {d.v === 2 && (
              <div className="pagebar">
                <button
                  disabled={dirty || busy || play}
                  onClick={() => show("Page flow")}
                >
                  Pages & flow
                </button>
                {(concept.order ?? []).map((k) => (
                  <button
                    className={current === k ? "soft" : ""}
                    key={k}
                    onClick={() => (play ? visit(k) : switchScreen(k))}
                  >
                    {concept.screens[k].name}
                  </button>
                ))}
              </div>
            )}
            <div className="stage">
              <div className="artboard" style={{ maxWidth: width }}>
                <div className="caption">
                  <span>
                    <Box />
                    {concept.name}
                    <small>
                      Draft r{d.rev}
                      {dirty && " · unsaved"}
                    </small>
                  </span>
                  {d.v === 1 && Object.keys(concept.screens).length > 1 && (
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
                    {width}
                    {frame && device === "native" ? " × " + frame.h : ""}px
                    &nbsp;·&nbsp; {zoom}%
                  </small>
                </div>
                <Preview
                  key={[
                    id,
                    variant,
                    current,
                    play,
                    playSession,
                    play ? history.length : 0,
                  ].join("/")}
                  d={d}
                  draw={draw}
                  onDraw={(box: Rect) => {
                    update({ [draw]: box });
                    drawing("");
                  }}
                  paused={paused}
                  scrub={scrub}
                  selectObject={selectObject}
                  variant={variant}
                  screen={current}
                  width={width}
                  height={device === "native" ? frame?.h : undefined}
                  zoom={scale}
                  selected={!play ? path : undefined}
                  onSelect={(p) => {
                    setScrub(undefined);
                    setLayer(p);
                    open(true);
                  }}
                  play={play}
                  intent={(label) => {
                    const dest = resolvePage(concept, label);
                    if (dest) visit(dest);
                    else fail("Preview only · " + label);
                  }}
                />
              </div>
            </div>
            <div className="mode">
              <button
                aria-pressed={!play}
                onClick={() => {
                  board(false);
                  test(false);
                }}
              >
                <MousePointer2 />
                Edit
              </button>
              {!play ? (
                <>
                  <button onClick={() => launch(current)}>
                    <Play />
                    Play
                  </button>
                  {d.v === 2 && (
                    <button onClick={() => launch(start(concept))}>
                      From start
                    </button>
                  )}
                </>
              ) : (
                <>
                  {[-1, 1].map((step) => (
                    <button
                      key={step}
                      aria-label={step < 0 ? "Back" : "Forward"}
                      disabled={!history[cursor + step]}
                      onClick={() => {
                        seek(cursor + step);
                        switchScreen(history[cursor + step]);
                      }}
                    >
                      {step < 0 ? <ChevronLeft /> : <ChevronRight />}
                    </button>
                  ))}
                  <button
                    aria-label="Restart"
                    onClick={() => launch(start(concept))}
                  >
                    <SkipBack />
                  </button>
                  <button
                    aria-label={paused ? "Resume motion" : "Pause motion"}
                    onClick={() => pause(!paused)}
                  >
                    {paused ? <Play /> : <Pause />}
                  </button>
                </>
              )}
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
              <fieldset disabled={busy || play}>
                <Inspector
                  d={d}
                  root={root}
                  path={path}
                  select={setLayer}
                  width={width}
                  assets={session.assets}
                  error={fail}
                  uploading={lock}
                  update={update}
                  extras={{
                    drawing,
                    draw,
                    scrub,
                    setScrub,
                    pickObject,
                    selectObject,
                  }}
                />
              </fieldset>
              <footer>
                <h3>
                  <GitBranch />
                  Implementation
                </h3>
                {task && (
                  <details open={task.status !== "completed"}>
                    <summary>
                      {task.claimant ?? "Waiting for agent"}{" "}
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
                          ". Verify the authorized checkout and prior mapped diff. For sync fetch changes first. Preserve local edits. Report changed source files and check outcomes with progress. Recheck claim, test and commit, then record_build or report_failure."
                        }
                      />
                    )}
                  </details>
                )}
                {d.v === 2 && (
                  <label>
                    Build folder{" "}
                    <select
                      aria-label="Build folder"
                      disabled={!!base?.target}
                      value={base?.target ?? target}
                      onChange={(e) => setTarget(e.target.value as Target)}
                    >
                      <option value="root">App root</option>
                      <option value="showroom">showroom/</option>
                    </select>
                  </label>
                )}
                {build?.preview && (
                  <a href={build.preview} target="_blank" rel="noreferrer">
                    Open verified site ↗
                  </a>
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
        <div className="empty-canvas">
          {id ? (
            "Opening design…"
          ) : (
            <div className="welcome">
              {desktop && (
                <>
                  <h1>Start a project</h1>
                  <p>
                    Run a coding task in a Git folder or sketch a new design.
                  </p>
                </>
              )}
              <div className="row">
                {desktop && (
                  <button className="primary" onClick={() => show("Run Codex")}>
                    <Play /> Start coding
                  </button>
                )}
                <button
                  className={desktop ? "soft" : "primary"}
                  onClick={() => show("Projects")}
                >
                  <Frame />
                  New canvas
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {base && (
        <Activity
          review={pending ?? base}
          events={session.events}
          running={session.running === id}
          note={
            variant && session.summary?.id === id
              ? session.summary.message
              : undefined
          }
        />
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
          {modal === "Figma" && desktop ? (
            <form
              className="agent-setup"
              onSubmit={async (e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const url = String(data.get("url") ?? "").trim();
                const frameUrl = String(data.get("frame") ?? "").trim();
                try {
                  if (url !== (session.figma ?? ""))
                    await api("figma", { id, url });
                  if (
                    frameKey &&
                    frameUrl !== (session.frames?.[frameKey] ?? "")
                  )
                    await api("figma", { id, frame: frameKey, url: frameUrl });
                  setSession({
                    ...session,
                    figma: url,
                    frames: { ...session.frames, [frameKey]: frameUrl },
                  });
                  show("");
                } catch (e) {
                  fail(String(e));
                  show("");
                }
              }}
            >
              {session.figma && (
                <a target="_blank" href={session.figma} rel="noreferrer">
                  Open project in Figma ↗
                </a>
              )}
              <label>
                Project link
                <input
                  name="url"
                  type="url"
                  placeholder="https://www.figma.com/design/…"
                  defaultValue={session.figma}
                />
              </label>
              {frameKey && current && (
                <>
                  {session.frames?.[frameKey] && (
                    <a
                      target="_blank"
                      href={session.frames[frameKey]}
                      rel="noreferrer"
                    >
                      Open {concept?.name} / {concept?.screens[current].name} in
                      Figma ↗
                    </a>
                  )}
                  <label>
                    Selected frame link
                    <input
                      type="url"
                      name="frame"
                      placeholder="Paste a link to the Figma frame"
                      defaultValue={session.frames?.[frameKey]}
                    />
                  </label>
                </>
              )}
              <p>
                Link a Figma file or prototype to this project. Clear the link
                to unlink it. Edits stay in the app where you make them.
              </p>
              <button className="primary">Save link</button>
            </form>
          ) : modal === "Run Codex" && desktop ? (
            <RunCodex
              id={id}
              started={(project) => {
                setSession({ ...session, running: project });
                if (project !== id) openProject(project);
                show("");
              }}
            />
          ) : modal === "Projects" ? (
            <Projects
              d={d}
              session={session}
              open={openProject}
              apply={structure}
            />
          ) : modal === "Page flow" && d && variant && current ? (
            <Pages
              d={d}
              k={variant}
              current={current}
              jump={(id, path) => {
                switchScreen(id);
                setLayer(path ?? "");
                show("");
              }}
              apply={structure}
            />
          ) : modal === "Product Feedback" ? (
            <Feedback session={session} />
          ) : modal === "Design brief" ? (
            <>
              <p>Copy this brief into your connected coding agent.</p>
              <textarea
                rows={6}
                value={d?.project?.brief ?? brief}
                readOnly={!!d?.project}
                onChange={(e) => write(e.target.value)}
              />
              <CopyButton
                value={
                  d?.project
                    ? d.project.brief +
                      " Project " +
                      d.id +
                      " at r" +
                      d.rev +
                      ". Read it first. Use describe focus pages. Patch the whole flow together. Name each design and screen, choose screen.frame {x,y,w,h} in pixels, place frames without overlap and connect them with @pageId links. Leave approval to me."
                    : brief +
                      " Use folio MCP design describe focus pages. Create named designs on one canvas with one patch. Choose screen.frame {x,y,w,h} for each screen and connect the flow with @pageId links. Use a new project on " +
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
              <AgentSetup />
            </>
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
