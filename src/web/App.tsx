import { blood } from "../shared/blood";
import React, { useEffect, useState, useRef } from "react";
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
  MousePointer2,
  X,
  Box,
  Save,
  FileText,
  LogOut,
  RotateCcw,
} from "lucide-react";
import { Projects, Pages } from "./Projects";
import { start, resolvePage } from "../shared/flow";
import { type Target, type Rect } from "../shared/design";
import { mergeEdits, preview, rebase } from "./draft";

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
    "Use the Folio MCP server. Call design with op describe and focus pages, then op tasks. If there is an approved task, verify the authorized checkout and claim it with handoff before implementing. Test and commit only the approved changes and record_build with evidence. Otherwise ask for my brief, create a draft, and wait for my approval. Never request reviewer credentials.";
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
            Register Folio for this Windows user. This agent can read and edit
            designs and claim approved work. Only reviewers can approve. Close
            the client before setup.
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
                    " · Restart the client, allow Folio, then paste the prompt.",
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
    [error, fail] = useState(""),
    [id, choose] = useState(""),
    [base, load] = useState<Read>(),
    [edits, edit] = useState<Record<string, unknown>>({}),
    [conflict, setConflict] = useState(0);
  const [v, pick] = useState("a"),
    [screen, setScreen] = useState(""),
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
        const update = blood("refresh", [base, latest, dirty]);
        if (update.conflict) setConflict(update.conflict);
        else if (update.load) load(latest);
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
  }, [id, login, dirty, busy, base]);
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
  const { variant, concept, current, root, path } = blood<{
    variant?: string;
    concept?: import("../shared/design").Variant;
    current?: string;
    root: string;
    path: string;
  }>("focus", [d, v, screen, layer]);
  const approval = variant ? d?.approvals[variant] : undefined,
    build = variant ? d?.builds[variant] : undefined,
    task = base?.task?.variant === variant ? base?.task : undefined;
  const width = mobile ? 390 : 1440;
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
    show("");
    test(false);
    switchScreen("");
    setTarget("root");
    pick("");
    load(undefined);
    if (id === base?.design.id) load(base);
    choose(id);
  }
  async function structure(values: Record<string, unknown>, next?: string) {
    if (!base || busy || dirty) return;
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
    } catch (e) {
      show("");
      fail(String(e));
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
                {s.name ?? (s.id === "alpine" ? "Alpine website" : s.id)}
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
                      switchScreen(start(item));
                      test(false);
                    }}
                  >
                    <div className="thumb" inert>
                      <Preview
                        d={d}
                        variant={key}
                        width={1440}
                        screen={start(item)}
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
                    {width}px &nbsp;·&nbsp; {zoom}%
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
              <button aria-pressed={!play} onClick={() => test(false)}>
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
                          ". Verify the authorized checkout and prior mapped diff. For sync fetch changes first. Preserve local edits. Recheck claim, test and commit, then record_build or report_failure."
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
          {modal === "Projects" ? (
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
                      ". Read it first. Patch two complete concepts into this project with the same page map, shared navigation, responsive interactions and @pageId links. Infer a minimal flow if unspecified. Leave approval to me."
                    : brief +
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
              <AgentSetup />
            </>
          )}
        </dialog>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
