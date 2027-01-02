import { test, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Service } from "../src/server/service.ts";
import { serve } from "../src/server/http.ts";
import { mkdtempSync, readFileSync, mkdirSync } from "node:fs";
import { once } from "node:events";
import { execFile } from "node:child_process";
import { pageContext } from "../scripts/agent";
test("SDK and browser adapters share state but never authority", async () => {
  mkdirSync(".local", { recursive: true });
  const dir = mkdtempSync(".local/sdk-"),
    db = new Service(dir);
  db.provision();
  const origin = "http://127.0.0.1:4383",
    url = new URL("/mcp", origin);
  const server = serve(db, 4383);
  await once(server, "listening");
  const client = new Client({ name: "folio-test", version: "1" });
  try {
    const headers = {
      Authorization: "Bearer " + readFileSync(dir + "/agent.key", "utf8"),
    };
    expect((await fetch(url, { method: "POST" })).status).toBe(401);
    expect(
      (
        await fetch(url, {
          method: "POST",
          headers: { ...headers, Origin: "https://evil.test" },
        })
      ).status,
    ).toBe(403);
    await client.connect(
      new StreamableHTTPClientTransport(url, { requestInit: { headers } }),
    );
    expect((await client.listTools()).tools.map((t) => t.name)).toEqual([
      "design",
    ]);
    const op = async (args: any) => {
      const response = await client.callTool({
        name: "design",
        arguments: args,
      });
      return JSON.parse((response.content as any)[0].text);
    };
    expect((await op({ op: "tasks", extra: 1 })).code).toBe("BAD_REQUEST");
    const pages = await op({ op: "describe", focus: "pages" });
    const full = await op({ op: "describe", full: true });
    expect(pages.timeline).toEqual(full.schema.$defs.timeline);
    expect(pages.$defs.frame).toEqual(full.schema.$defs.frame);
    const prompt = pageContext(pages);
    expect(prompt.length).toBeLessThan(JSON.stringify(pages).length);
    expect(JSON.parse(prompt)).toMatchObject({
      example: pages.example.set,
      frame: { scale: "number 0.1..4", opacity: "number 0..1" },
      timeline: { from: "frame", to: "frame", duration: "number 50..10000" },
    });
    expect(pages).not.toHaveProperty("legacySchema");
    expect(JSON.stringify(pages).length).toBeLessThan(
      JSON.stringify(full).length / 4,
    );
    expect(
      (await op({ op: "describe", focus: "pages", full: true })).code,
    ).toBe("BAD_REQUEST");
    expect((await op(pages.example)).rev).toBe(1);
    // An existing ID must fail before invoking Codex, even without a CLI installed.
    const duplicate = await new Promise<string>((resolve) => {
      const child = execFile(
        process.execPath,
        ["--import", "tsx", "scripts/draft.ts", "d1"],
        {
          env: { ...process.env, PORT: "4383", FOLIO_DIR: dir, PATH: "" },
          timeout: 5000,
        },
        (error, _, stderr) => resolve(error ? stderr : ""),
      );
      child.stdin!.end("Create a second project");
    });
    expect(duplicate).toContain("Project d1 already exists at revision 1");
    const node = await op({
      op: "read",
      id: "d1",
      variant: "a",
      screen: "home",
      node: "title",
    });
    expect(node.value.text).toBe("Editorial");
    expect(node).not.toHaveProperty("design");
    const approval = {
      op: "approve",
      id: "d1",
      variant: "a",
      rev: 1,
      mode: "build",
    };
    expect((await op(approval)).code).toBe("FORBIDDEN");
    function post(path: string, body: any, cookie = "", from = origin) {
      return fetch(origin + "/api/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: from,
          Cookie: cookie,
        },
        body: JSON.stringify(body),
      });
    }
    expect((await post("design", approval)).status).toBe(401);
    const reviewerKey = readFileSync(dir + "/reviewer.key", "utf8");
    expect(
      (await post("login", { key: headers.Authorization.slice(7) })).status,
    ).toBe(401);
    expect(
      (await post("design", approval, "folio=" + reviewerKey)).status,
    ).toBe(401);
    const cookie = (
      await post("login", { key: readFileSync(dir + "/reviewer.key", "utf8") })
    ).headers
      .get("set-cookie")!
      .split(";")[0];
    expect(cookie.startsWith("folio_session=")).toBe(true);
    expect(cookie.includes(reviewerKey)).toBe(false);
    expect((await post("design", approval, cookie + "invalid")).status).toBe(
      401,
    );
    expect(
      (
        await fetch(origin + "/api/images", {
          method: "POST",
          headers: {
            Origin: origin,
            "Content-Type": "image/png",
            Cookie: cookie,
          },
          body: "not an image",
        })
      ).status,
    ).toBe(400);
    expect(
      (await post("design", approval, cookie, "http://evil.test")).status,
    ).toBe(403);
    const { task } = await (await post("design", approval, cookie)).json();
    expect((await op({ op: "tasks" })).batch).toBeUndefined();
    const second = structuredClone(pages.example);
    second.id = "d2";
    second.set["/project"].brief = "Second build";
    await op(second);
    const approved = await (
      await post("design", { ...approval, id: "d2" }, cookie)
    ).json();
    await op({
      op: "patch",
      id: "d2",
      base: 1,
      set: { "/project/brief": "Unapproved revision" },
    });
    const queue = await op({ op: "tasks" });
    expect(queue.batch.items).toEqual([
      { task, brief: "Make room for ideas" },
      { task: approved.task, brief: "Second build" },
    ]);
    expect((await op({ op: "tasks", id: "d1" })).batch).toBeUndefined();
    const pin = { id: "d1", variant: "a", rev: 1, task };
    const progress = {
      op: "progress",
      ...pin,
      event: { kind: "changed", file: "src/Hero.tsx" },
    };
    const activity = (id: string, session = cookie) =>
      fetch(origin + "/api/session/" + id, { headers: { Cookie: session } });
    expect((await activity("d1", "")).status).toBe(401);
    expect((await activity("unknown")).status).toBe(404);
    expect((await op(progress)).code).toBe("NOT_CLAIMED");
    expect((await op({ op: "handoff", ...pin })).rev).toBe(1);
    expect((await post("design", progress, cookie)).status).toBe(403);
    expect((await op({ ...progress, id: "d2" })).code).toBe("STALE_TASK");
    expect(await op(progress)).toEqual({ task });
    const { events: feed, version } = await (await activity("d1")).json();
    const poll = () =>
      fetch(origin + "/api/session/d1", {
        headers: { Cookie: cookie, "X-Board-Version": version },
      });
    expect((await poll()).status).toBe(204);
    const stdio = new Service(dir);
    try {
      stdio.call(stdio.auth(headers.Authorization.slice(7)), {
        ...progress,
        event: { kind: "passed", check: "unit" },
      });
    } finally {
      stdio.db.close();
    }
    expect((await poll()).status).toBe(200);
    expect(feed[0]).toMatchObject({
      status: "changed",
      value: "src/Hero.tsx",
      task,
      rev: 1,
    });
    expect(
      JSON.stringify((await (await activity("d2")).json()).events),
    ).not.toContain("Hero.tsx");
    expect((await op({ op: "tasks" })).batch).toBeUndefined();
    expect(
      (
        await op({
          op: "report_failure",
          ...pin,
          reason: "conflict",
          detail: "local edit TEST_PRIVATE_LOG",
        })
      ).status,
    ).toBe("blocked");
    expect((await op(progress)).code).toBe("STALE_TASK");
    expect(await (await activity("d1")).text()).not.toContain(
      "TEST_PRIVATE_LOG",
    );
    expect(JSON.stringify(db.all("SELECT * FROM task_events"))).not.toContain(
      "TEST_PRIVATE_LOG",
    );
    const other = await (await post("design", approval, cookie)).json();
    pin.task = other.task;
    await op({ op: "handoff", ...pin });
    const result = await op({
      op: "record_build",
      ...pin,
      ref: "a".repeat(40),
      map: { "home/title": { file: "index.html", anchor: "title" } },
      checks: ["page"],
    });
    expect(result.status).toBe("completed");
    expect((await post("logout", {}, cookie)).status).toBe(200);
    expect((await post("design", approval, cookie)).status).toBe(401);
    const fresh = db.login(reviewerKey);
    db.run("UPDATE reviewer_sessions SET expires=0");
    expect(() => db.session(fresh)).toThrow("UNAUTHORIZED");
    const rotated = db.login(reviewerKey);
    db.provision(true);
    expect(() => db.session(rotated)).toThrow("UNAUTHORIZED");
    expect((await post("login", { key: reviewerKey })).status).toBe(401);
    expect((await fetch(url, { method: "POST", headers })).status).toBe(401);
  } finally {
    await client.close();
    server.closeAllConnections();
    server.close();
    db.db.close();
  }
});
