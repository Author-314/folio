import { blood } from "../shared/blood";
import React, { useState } from "react";
import { ArrowUp, ArrowDown, Folder, Plus, Copy, Trash2 } from "lucide-react";
import { changePage, uid, upgrade, flow, start } from "../shared/flow";
import type { Design, Variant } from "../shared/design";
import { design, type Session } from "./api";
import type { Edits } from "./draft";

export function Projects({
  session,
  open,
  d,
  apply,
}: {
  session: Session;
  open: (id: string) => void;
  d?: Design;
  apply: (values: Edits) => void;
}) {
  const [message, fail] = useState("");
  return (
    <div className="projects">
      {session.designs.map((p) => (
        <button key={p.id} onClick={() => open(p.id)}>
          <Folder />
          {p.name ?? p.id}
          <small>r{p.rev}</small>
        </button>
      ))}
      {d?.v === 1 && (
        <button className="soft" onClick={() => apply(upgrade(d))}>
          Enable interactive pages for {d.id}
        </button>
      )}
      {d?.project && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            apply({
              "/project": { name: f.get("name"), brief: f.get("brief") },
            });
          }}
        >
          <label>
            Project name
            <input name="name" defaultValue={d.project.name} required />
          </label>
          <label>
            Project brief
            <textarea name="brief" defaultValue={d.project.brief} />
          </label>
          <button>Save project</button>
        </form>
      )}
      <h3>New project</h3>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            const id = uid();
            await design({
              op: "patch",
              id,
              base: 0,
              set: {
                "/project": {
                  name: String(f.get("name")).trim(),
                  brief: String(f.get("brief")),
                },
              },
            });
            open(id);
          } catch (e) {
            fail(String(e));
          }
        }}
      >
        <input name="name" placeholder="Project name" required />
        <textarea
          name="brief"
          placeholder="Pages, flows and creative direction"
        />
        <button className="primary">
          <Plus />
          Create project
        </button>
      </form>
      <p>{message}</p>
    </div>
  );
}
export function Destination({
  v,
  value,
  onChange,
  label = "Destination",
}: {
  v: Variant;
  value?: string;
  onChange: (to: string) => void;
  label?: string;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option disabled value="">
          Choose a page
        </option>
        {v.order?.map((id) => (
          <option
            key={id}
            value={v.screens[id].route === value ? value : "@" + id}
          >
            {v.screens[id].name} · {v.screens[id].route}
          </option>
        ))}
        {v.outside?.map((route) => (
          <option key={route} value={route}>
            {route.startsWith("/") ? "Repo" : "External"} · {route}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Pages({
  d,
  k,
  current,
  jump,
  apply,
}: {
  d: Design;
  k: string;
  current: string;
  jump: (id: string, path?: string) => void;
  apply: (values: Edits, next?: string) => void;
}) {
  const v = d.variants[k],
    order = v.order!,
    prefix = "/variants/" + k,
    page = v.screens[current];
  const { edges, unreachable } = flow(d, k);
  const [message, error] = useState("");
  function move(i: number, offset: number) {
    apply({ [prefix + "/order"]: blood("move", [order, i, offset]) });
  }
  function add(name: string, route: string, duplicate = false) {
    const key = uid();
    const edits = blood("addPage", [
      prefix,
      order,
      key,
      name,
      route,
      duplicate ? page : undefined,
    ]);
    if (page.frame) {
      const right = Math.max(
        ...Object.values(d.variants).flatMap((v) =>
          Object.values(v.screens).map((s) =>
            s.frame ? s.frame.x + s.frame.w : 0,
          ),
        ),
      );
      edits[prefix + "/screens/" + key].frame = {
        ...page.frame,
        x: Math.min(1000000, right + 160),
      };
    }
    apply(edits, key);
  }
  return (
    <div className="projects">
      <h3>Pages in {v.name}</h3>
      {order.map((id, i) => (
        <div className="row" key={id}>
          <button
            className={id === current ? "soft" : "grow"}
            onClick={() => jump(id)}
          >
            {v.screens[id].name} · {v.screens[id].route}
          </button>
          <button
            aria-label={"Up " + id}
            disabled={!i}
            onClick={() => move(i, -1)}
          >
            <ArrowUp />
          </button>
          <button
            aria-label={"Down " + id}
            disabled={i === order.length - 1}
            onClick={() => move(i, 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
      <label>
        Start page
        <select
          value={start(v)}
          onChange={(e) => apply({ [prefix + "/start"]: e.target.value })}
        >
          {order.map((id) => (
            <option key={id} value={id}>
              {v.screens[id].name}
            </option>
          ))}
        </select>
      </label>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
              "value",
            ),
            name = String(f.get("name")),
            route = String(f.get("route"));
          if (action === "create") return add(name, route);
          if (action === "duplicate")
            return add(name + " copy", route + "-" + uid().slice(2, 7), true);
          try {
            const edits = changePage(d, k, current, route),
              next = edits[prefix] as Variant;
            next.screens[current].name = name;
            next.screens[current].standalone = f.has("solo");
            apply(edits);
          } catch (err) {
            error(String(err));
          }
        }}
      >
        <div className="pair">
          <label>
            Page name
            <input name="name" defaultValue={page.name} required />
          </label>
          <label>
            Route
            <input name="route" defaultValue={page.route} required />
          </label>
        </div>
        <label>
          <input type="checkbox" name="solo" defaultChecked={page.standalone} />{" "}
          Stand-alone page
        </label>
        <div className="row">
          <button value="save">Save page</button>
          <button value="duplicate">
            <Copy />
            Duplicate
          </button>
        </div>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          add(String(f.get("new")), String(f.get("route")));
        }}
      >
        <div className="row">
          <input required name="new" placeholder="New page" />
          <input required name="route" placeholder="/route" />
          <button>
            <Plus />
            Add
          </button>
        </div>
      </form>
      {order.length > 1 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const id = String(new FormData(e.currentTarget).get("replace"));
            try {
              if (
                confirm("Remove " + page.name + " and redirect inbound links?")
              )
                apply(changePage(d, k, current, null, id), id);
            } catch (err) {
              error(String(err));
            }
          }}
        >
          <div className="row">
            <select aria-label="Redirect removed page to" name="replace">
              {order
                .filter((id) => id !== current)
                .map((id) => (
                  <option key={id} value={id}>
                    Redirect to {v.screens[id].name}
                  </option>
                ))}
            </select>
            <button>
              <Trash2 />
              Remove
            </button>
          </div>
        </form>
      )}
      {message && <p role="alert">{message}</p>}
      <h3>Page flow</h3>
      {unreachable.map((id) => (
        <p key={id}>Unreachable · {v.screens[id].name}</p>
      ))}
      {edges.map((edge, i) => (
        <div className="flow" key={i}>
          <button onClick={() => jump(edge.from, edge.origin)}>
            {v.screens[edge.from].name} · {edge.label}
          </button>
          <Destination
            v={v}
            value={edge.to}
            onChange={(to) => apply({ [edge.path]: to })}
          />
          {edge.end ? (
            <button onClick={() => jump(edge.end!)}>
              Open {v.screens[edge.end].name}
            </button>
          ) : (
            <small>
              {v.outside?.includes(edge.to)
                ? "Outside Whichrev · simulated in Play"
                : "Missing destination"}
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
