import express, { type ErrorRequestHandler, type Request } from "express";
import { resolve } from "node:path";
import { Feedback } from "./feedback.ts";
import { Service } from "./service.ts";
import { Fault, ensure } from "./contract.ts";
import { sessionLifetime } from "./db.ts";
import { handleMcp } from "./mcp.ts";

const cookie = { httpOnly: true, sameSite: "strict" as const, path: "/api" };
const token = (req: Request) =>
  req.headers.cookie?.match(
    /(?:^|; *)folio_session=([a-f0-9]{64})(?:;|$)/,
  )?.[1] ?? "";
const json = express.json({ limit: "2mb", inflate: false });

export function serve(s: Service, port: number) {
  const app = express(),
    host = "127.0.0.1:" + port,
    origin = "http://" + host;
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    ensure(
      req.headers.host === host &&
        (!req.headers.origin || req.headers.origin === origin),
      "FORBIDDEN",
    );
    if (req.method !== "GET" && req.path !== "/mcp")
      ensure(req.headers.origin === origin, "FORBIDDEN");
    res.set({
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });
  function agent(req: Request) {
    const key = req.headers.authorization?.match(
      /^Bearer ([a-f0-9]{64})$/,
    )?.[1];
    ensure(key, "UNAUTHORIZED");
    const actor = s.auth(key);
    ensure(actor.role === "agent", "FORBIDDEN");
    return actor;
  }
  app.all("/mcp", (req, res, next) => {
    res.locals.actor = agent(req);
    if (req.method === "POST") return next();
    res.set("Allow", "POST").sendStatus(405);
  });
  app.post("/mcp", json, (req, res) =>
    handleMcp(s, res.locals.actor, req, res),
  );
  app.post(
    "/api/login",
    express.json({ limit: "1kb", inflate: false }),
    (req, res) => {
      const session = s.login(req.body?.key);
      res
        .cookie("folio_session", session, {
          ...cookie,
          maxAge: sessionLifetime,
        })
        .clearCookie("folio", { path: "/" })
        .json({ ok: true });
    },
  );
  app.post("/api/logout", (req, res) => {
    s.logout(token(req));
    res.clearCookie("folio_session", cookie).json({ ok: true });
  });
  app.use(
    "/api",
    (req, res, next) => {
      res.locals.actor = s.session(token(req));
      next();
    },
    json,
  );
  app.get("/api/session", (req, res) => {
    const a = res.locals.actor;
    res.json({
      ...a,
      ...s.one("SELECT label FROM repos WHERE repo=?", a.repo),
      agent: s.one(
        "SELECT actor,lastSeen FROM actors JOIN repo_access USING(actor) WHERE role='agent' AND repo=? AND secret IS NOT NULL",
        a.repo,
      ),
      designs: s.all(
        "SELECT id,rev,json_extract(content,'$.project.name') name FROM designs JOIN design_revisions USING(id,rev) WHERE repo=? ORDER BY id",
        a.repo,
      ),
      assets: s
        .all("SELECT ref FROM asset_blobs WHERE repo=?", a.repo)
        .map((r) => r.ref),
    });
  });
  const feedback = new Feedback(s);
  app.post("/api/feedback", (req, res) => {
    res.json(feedback.call(res.locals.actor, req.body));
  });
  app.post("/api/design", (req, res) => {
    res.json(s.call(res.locals.actor, req.body));
  });
  app.post(
    "/api/images",
    express.raw({
      type: ["image/png", "image/jpeg", "image/webp"],
      limit: "5mb",
      inflate: false,
    }),
    async (req, res) => {
      const a = res.locals.actor;
      ensure(Buffer.isBuffer(req.body), "INVALID_IMAGE");
      res.json({ ref: await s.image(a.repo, req.body) });
    },
  );
  app.post(
    "/api/models",
    express.raw({
      type: ["model/gltf-binary", "application/octet-stream"],
      limit: "5mb",
      inflate: false,
    }),
    (req, res) => {
      ensure(Buffer.isBuffer(req.body), "INVALID_GLB");
      res.json({ ref: s.model(res.locals.actor.repo, req.body) });
    },
  );
  app.get(/^\/(?:api\/)?assets\/([0-9a-f]{64}\.(?:png|glb))$/, (req, res) => {
    const a = res.locals.actor ?? agent(req);
    const name = req.params[0];
    ensure(
      s.one(
        "SELECT 1 FROM asset_blobs WHERE repo=? AND ref=?",
        a.repo,
        "/assets/" + name,
      ),
      "NOT_FOUND",
    );
    res.sendFile(name, { root: resolve(s.dir, "assets") });
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ code: "NOT_FOUND" });
  });
  app.use(express.static(resolve(import.meta.dirname, "../../dist")));
  app.use(((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof Fault)
      res
        .status(
          (
            {
              UNAUTHORIZED: 401,
              FORBIDDEN: 403,
              NOT_FOUND: 404,
              STALE_REVISION: 409,
              STALE_TASK: 409,
              VARIANT_LOCKED: 409,
              ALREADY_LINKED: 409,
              RUN_ACTIVE: 409,
              KEY_REUSED: 409,
            } as Record<string, number>
          )[err.code] ?? 400,
        )
        .json(err.json());
    else if (err.errcode === 5)
      res.status(503).set("Retry-After", "1").json({ code: "DATABASE_BUSY" });
    else if (err.type === "entity.too.large")
      res.status(413).json({ code: "PAYLOAD_TOO_LARGE" });
    else if (err.type === "entity.parse.failed")
      res.status(400).json({ code: "INVALID_JSON" });
    else {
      const status = err.status ?? 500;
      if (status >= 500)
        console.error(req.method, req.path.split("/")[1], err.code ?? err.name);
      res.status(status).json({ code: "REQUEST_FAILED" });
    }
  }) as ErrorRequestHandler);
  return app.listen(port, "127.0.0.1");
}
