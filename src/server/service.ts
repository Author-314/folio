import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  properties,
  maps,
  type Build,
  type Design,
  type Task,
} from "../shared/design.ts";
import schema from "../../design.v2.schema.json" with { type: "json" };
import legacySchema from "../../design.schema.json" with { type: "json" };
import { Store, type Actor } from "./db.ts";
import {
  operations,
  ensure,
  help,
  example,
  type Operation,
} from "./contract.ts";
import {
  apply,
  canonical,
  delta,
  mapping,
  project,
  safeUrl,
  validate,
} from "./domain.ts";
const tasks =
  "SELECT t.*,a.id,a.rev,a.variant,(SELECT target FROM designs WHERE id=a.id) target FROM implementation_tasks t JOIN approvals a USING(approval) ";
type Op<K extends Operation["op"]> = Extract<Operation, { op: K }>;
type Head = {
  id: string;
  repo: string;
  rev: number;
  chosen: string | null;
  target: "root" | "showroom" | null;
  currentApproval: number | null;
  currentReceipt: number | null;
};
type State = { head: Head; active?: Task; prior?: Build };
const context = ({ head, prior }: State) => ({
  current: head.rev,
  approval: head.currentApproval,
  receipt: head.currentReceipt,
  ref: prior?.ref,
});
const json = JSON.stringify;
export class Service extends Store {
  call(who: Actor, input: unknown): any {
    const parsed = operations.safeParse(input);
    ensure(parsed.success, "BAD_REQUEST", parsed.error?.message);
    const o = parsed.data;
    const mode = ["describe", "tasks", "read", "changes"].includes(o.op)
      ? "read"
      : "write";
    return this.tx(() => {
      this.access(who);
      if (o.op === "approve") ensure(who.role !== "agent", "FORBIDDEN");
      if (
        [
          "tasks",
          "changes",
          "handoff",
          "report_failure",
          "record_build",
        ].includes(o.op)
      )
        ensure(who.role === "agent", "FORBIDDEN");

      const key = "key" in o ? o.key : undefined;
      if (key) {
        const found = this.one<{ request: string; result: string }>(
          "SELECT * FROM mutation_replays WHERE actor=? AND op=? AND key=?",
          who.actor,
          o.op,
          key,
        );
        if (found) {
          ensure(isDeepStrictEqual(JSON.parse(found.request), o), "KEY_REUSED");
          if (o.op === "handoff")
            ensure(
              this.one(
                "SELECT 1 FROM implementation_tasks WHERE task=? AND status='claimed' AND claimant=?",
                o.task,
                who.actor,
              ),
              "STALE_TASK",
            );
          return JSON.parse(found.result);
        }
      }

      const result = this.execute(who, o);
      if (key)
        this.run(
          "INSERT INTO mutation_replays VALUES(?,?,?,?,?)",
          who.actor,
          o.op,
          key,
          json(o),
          json(result),
        );

      return result;
    }, mode);
  }

  private snapshot(id: string, rev: number): Design {
    const row = this.one<{ content: string }>(
      "SELECT content FROM design_revisions WHERE id=? AND rev=?",
      id,
      rev,
    );
    ensure(row, "NOT_FOUND");
    const d: Design = JSON.parse(row.content);
    for (const k of maps) d[k] ??= {};
    return d;
  }
  private receipt(key?: number | null): Build | undefined {
    return key
      ? JSON.parse(
          this.one<{ build: string }>(
            "SELECT build FROM build_receipts WHERE receipt=?",
            key,
          )!.build,
        )
      : undefined;
  }

  private execute(who: Actor, o: Operation) {
    const { actor, repo } = who;
    if (o.op === "describe" && o.focus === "pages") {
      ensure(!o.full, "BAD_REQUEST", "Choose focus or full");
      const { action, frame, timeline, id } = schema.$defs;
      return {
        v: 2,
        repo,
        example,
        ids: id.pattern,
        nodes:
          "stack(children), text(text), link(text,to), button(text,action), form(children,label,action), input(name,label). Each node has t, optional style and at with min-width keys. Reference actions by ID. Use @screenId destinations.",
        action: action.properties.kind.enum,
        exampleAction: { kind: "navigate", intent: "Go home", to: "@home" },
        transition:
          "Set screen.transition to the ID of an entry timeline with loop false. Each endpoint must include all frame fields.",
        timeline,
        $defs: { frame },
        properties,
        more: "describe full=true for the complete schemas",
      };
    }
    if (o.op === "describe")
      return {
        v: 2,
        versions: [1, 2],
        targets: { root: ".", showroom: "showroom" },
        repo,
        help,
        example,
        ...(o.full
          ? {
              schema,
              legacySchema,
              properties,
              allowedOrigins: ["https://example.com"],
            }
          : {}),
      };
    if (o.op === "tasks")
      return {
        tasks: this.all<Task>(
          tasks +
            "WHERE t.repo=? AND (t.status='queued' OR (t.status='claimed' AND claimant=?)) AND (? IS NULL OR a.id=?) ORDER BY approval",
          repo,
          actor,
          o.id ?? null,
          o.id ?? null,
        ).map((t) => {
          const prior = this.receipt(t.prior);
          return {
            ...t,
            priorBuild: prior && { rev: prior.rev, ref: prior.ref },
          };
        }),
      };

    const { id } = o;
    const head = this.one<Head>("SELECT * FROM designs WHERE id=?", id);
    ensure(!head || head.repo === repo, "FORBIDDEN");
    if (o.op === "patch") return this.patch(o, who, head);
    ensure(head, "NOT_FOUND");
    const state: State = {
      head,
      prior: this.receipt(head.currentReceipt),
      active: this.one<Task>(tasks + "WHERE approval=?", head.currentApproval),
    };
    if (o.op === "read") return this.read(o, state);
    if (o.op === "approve") return this.approve(o, state, actor);
    return this.implement(o, state, actor);
  }

  private patch(o: Op<"patch">, { actor, repo }: Actor, head?: Head) {
    const { id } = o,
      current = head?.rev ?? 0,
      chosen = head?.chosen,
      info = head
        ? context({ head, prior: this.receipt(head.currentReceipt) })
        : { current };
    ensure(o.base === current, "STALE_REVISION", "Draft has changed", info);
    const d: Design = current
      ? this.snapshot(id, current)
      : {
          id,
          v: 1,
          repo,
          rev: 1,
          variants: {},
          actions: {},
          assets: {},
          tokens: {},
          components: {},
          approvals: {},
          builds: {},
        };
    if (d.v === 1 && Object.hasOwn(o.set, "/project")) {
      ensure(
        !current ||
          this.one(
            "SELECT 1 FROM actors WHERE actor=? AND role!='agent'",
            actor,
          ),
        "FORBIDDEN",
      );
      d.v = 2;
      d.scenes = {};
      d.timelines = {};
    }
    const before = Object.keys(d.variants);
    const edits = apply(d, o);
    d.rev = current + 1;
    validate(
      d,
      (r) =>
        !!this.one("SELECT 1 FROM asset_blobs WHERE ref=? AND repo=?", r, repo),
    );
    ensure(!chosen || Object.hasOwn(d.variants, chosen), "VARIANT_LOCKED");
    if (!edits.length) return { id, rev: current };
    if (!current)
      this.run(
        "INSERT INTO designs(id,repo,rev) VALUES(?,?,?)",
        id,
        repo,
        d.rev,
      );
    else this.run("UPDATE designs SET rev=? WHERE id=?", d.rev, id);
    for (const v of Object.keys(d.variants))
      if (!before.includes(v))
        ensure(
          this.run("INSERT OR IGNORE INTO variant_ids VALUES(?,?)", id, v)
            .changes,
          "VARIANT_REUSED",
        );
    this.run("INSERT INTO design_revisions VALUES(?,?,?)", id, d.rev, json(d));
    for (const edit of edits)
      this.run(
        "INSERT INTO design_edits VALUES(?,?,?,?)",
        id,
        d.rev,
        actor,
        json(edit),
      );
    return { id, rev: d.rev };
  }

  private read(o: Op<"read">, { head, active, prior }: State) {
    const { id, rev: current, chosen, repo } = head;
    ensure(
      !(o.full && o.variant) &&
        (!o.node || o.screen) &&
        (!o.screen || o.variant),
      "BAD_REQUEST",
    );
    const d = this.snapshot(id, o.rev ?? current);
    const historical = o.rev !== undefined;
    if (!historical && active) {
      d.approvals[active.variant] = {
        rev: active.rev,
        by: this.one<{ actor: string }>(
          "SELECT actor FROM approvals WHERE approval=?",
          active.approval,
        )!.actor,
      };
      if (prior) d.builds[active.variant] = prior;
    }
    canonical(d);
    const meta = historical
      ? { reviewOmitted: true }
      : {
          chosen,
          target: head.target,
          task: active,
          receipt: head.currentReceipt,
        };
    if (o.full) return { design: d, ...meta };
    if (!o.variant)
      return {
        id,
        repo,
        rev: d.rev,
        variants: Object.fromEntries(
          Object.entries(d.variants).map(([k, v]) => [k, v.name]),
        ),
        approvals: d.approvals,
        builds: d.builds,
        ...meta,
      };
    ensure(Object.hasOwn(d.variants, o.variant), "NOT_FOUND");
    const selected = d.variants[o.variant];
    if (o.screen)
      ensure(Object.hasOwn(selected.screens, o.screen), "NOT_FOUND");
    const screen = o.screen ? selected.screens[o.screen] : undefined;
    if (o.node)
      ensure(screen && Object.hasOwn(screen.nodes, o.node), "NOT_FOUND");
    const value = o.node ? screen!.nodes[o.node] : (screen ?? selected);
    return { id, rev: d.rev, value, ...meta };
  }

  private event(
    actor: string,
    task: string,
    status: Task["status"],
    detail?: string,
  ) {
    this.run(
      "INSERT INTO task_events(task,actor,status,detail) VALUES(?,?,?,?)",
      task,
      actor,
      status,
      detail ?? null,
    );
  }

  private approve(o: Op<"approve">, state: State, actor: string) {
    const { head, active, prior } = state,
      info = context(state);
    const { id, rev: current, chosen, repo } = head,
      { variant } = o;
    ensure(
      o.rev === current,
      "STALE_REVISION",
      "Review the latest draft",
      info,
    );
    ensure(
      Object.hasOwn(this.snapshot(id, current).variants, variant),
      "NOT_FOUND",
    );
    ensure(!chosen || chosen === variant, "VARIANT_LOCKED");
    ensure(
      prior ? o.mode === "sync" : o.mode === "build",
      "INVALID_MODE",
      undefined,
      info,
    );
    const target = o.target ?? head.target ?? "root";
    ensure(!head.target || head.target === target, "TARGET_LOCKED");
    if (active && ["queued", "claimed"].includes(active.status)) {
      this.run(
        "UPDATE implementation_tasks SET status='superseded' WHERE task=?",
        active.task,
      );
      this.event(actor, active.task, "superseded");
    }
    const approval = this.run(
      "INSERT INTO approvals(id,rev,variant,actor) VALUES(?,?,?,?)",
      id,
      current,
      variant,
      actor,
    ).lastInsertRowid;
    const task = "t" + randomUUID();
    this.run(
      "UPDATE designs SET target=?,chosen=?,currentApproval=? WHERE id=?",
      target,
      variant,
      approval,
      id,
    );
    this.run(
      "INSERT INTO implementation_tasks(task,approval,repo,prior,mode,status) VALUES(?,?,?,?,?,'queued')",
      task,
      approval,
      repo,
      head.currentReceipt,
      o.mode,
    );
    this.event(actor, task, "queued");
    return { task, approval, rev: current };
  }

  private implement(
    o: Op<"handoff" | "changes" | "report_failure" | "record_build">,
    { head, active, prior }: State,
    actor: string,
  ) {
    const { id, repo } = head,
      { variant } = o;
    const rev = o.op === "changes" ? o.to : o.rev;
    ensure(
      active &&
        o.task === active.task &&
        active.rev === rev &&
        active.variant === variant &&
        active.prior === head.currentReceipt &&
        ["queued", "claimed"].includes(active.status),
      "STALE_TASK",
      "Check tasks again",
      context({ head, prior }),
    );
    const { task } = o,
      d = this.snapshot(id, rev);
    if (o.op === "handoff" && active.status === "queued") {
      ensure(
        !this.one(
          "SELECT task FROM implementation_tasks WHERE repo=? AND status='claimed'",
          repo,
        ),
        "CHECKOUT_BUSY",
      );
      this.run(
        "UPDATE implementation_tasks SET status='claimed', claimant=? WHERE task=? AND status='queued'",
        actor,
        task,
      );
      active.claimant = actor;
      this.event(actor, task, "claimed");
    }
    ensure(active.claimant === actor, "NOT_CLAIMED");
    if (o.op === "handoff")
      return {
        task,
        id,
        repo,
        variant,
        rev,
        mode: active.mode,
        prior,
        priorReceipt: active.prior,
        target: head.target,
        folder: head.target === "showroom" ? "showroom" : ".",
        v: d.v,
        project: d.project,
        ...project(d, variant).data,
      };
    if (o.op === "changes") {
      ensure(
        active.mode === "sync" && prior && o.from === prior.rev,
        "STALE_TASK",
        undefined,
        context({ head, prior }),
      );
      const audit = this.all<{ actor: string; edit: string }>(
        "SELECT actor,edit FROM design_edits WHERE id=? AND rev>? AND rev<=? ORDER BY rev",
        id,
        o.from,
        rev,
      ).map((r) => ({ actor: r.actor, ...JSON.parse(r.edit) }));
      return {
        from: o.from,
        to: rev,
        edits: delta(this.snapshot(id, o.from), d, variant, prior.map, audit),
      };
    }
    if (o.op === "report_failure") {
      this.run(
        "UPDATE implementation_tasks SET status='blocked',reason=?,detail=? WHERE task=?",
        o.reason,
        o.detail,
        task,
      );
      this.event(actor, task, "blocked", o.reason + " " + o.detail);
      return { task, status: "blocked" };
    }
    return this.record(o, d, head, active, prior, actor);
  }

  private record(
    o: Op<"record_build">,
    d: Design,
    head: Head,
    active: Task,
    prior: Build | undefined,
    actor: string,
  ) {
    const { id, variant, task, rev, ref, checks, preview } = o;
    if (
      preview &&
      preview !== "http://127.0.0.1:4321/" &&
      preview !== "http://127.0.0.1:4320/"
    )
      safeUrl(preview);
    const build = {
      rev,
      ref,
      checks,
      map: mapping(d, variant, o.map ?? prior?.map),
      preview,
    };
    d.builds[variant] = build;
    canonical(d);
    if (head.target === "showroom")
      ensure(
        Object.values(build.map).every((loc) =>
          loc.file.startsWith("showroom/"),
        ),
        "OUTSIDE_TARGET",
      );
    const receipt = this.run(
      "INSERT INTO build_receipts(task,build) VALUES(?,?)",
      task,
      json(build),
    ).lastInsertRowid;
    ensure(
      this.run(
        "UPDATE designs SET currentReceipt=? WHERE id=? AND currentApproval=? AND currentReceipt IS ?",
        receipt,
        id,
        active.approval,
        head.currentReceipt,
      ).changes,
      "STALE_TASK",
    );
    this.run(
      "UPDATE implementation_tasks SET status='completed' WHERE task=?",
      task,
    );
    this.event(actor, task, "completed");
    return { task, rev, receipt, ref, status: "completed" };
  }
}
