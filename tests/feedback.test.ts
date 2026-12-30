import { test, expect, vi } from "vitest";
import { mkdirSync, mkdtempSync } from "node:fs";
import { Store, type Actor } from "../src/server/db.ts";
import { Feedback, validateResearch } from "../src/server/feedback.ts";
const actor: Actor = { actor: "reviewer1", repo: "demo", role: "maintainer" };
const candidate = {
  job: "Review handoff",
  classification: "verified gap",
  friction: "No receipt",
  confidence: "Reproduced",
  behavior: "Show receipt",
  criterion: "Receipt is visible",
  impact: 5,
  effort: 2,
  sources: [1],
};
test("consent, model output, evidence integrity, approval and restart", async () => {
  mkdirSync(".local", { recursive: true });
  const db = new Store(mkdtempSync(".local/research-"));
  db.provision();
  const service = new Feedback(db);
  const call = (o: any): any => service.call(actor, o);
  const source = {
    op: "source",
    url: "https://example.com/review",
    body: "Review code",
    verification: "Reproduced via the local test case",
    available: true,
    date: "",
  };
  try {
    expect(() =>
      call({ op: "submit", body: "Private", consent: false }),
    ).toThrow();
    expect(() => service.call({ ...actor, role: "reviewer" }, source)).toThrow(
      "FORBIDDEN",
    );
    call(source);
    call({ ...source, body: "Review   code" });
    call({ ...source, available: false, body: "Unavailable" });
    call({ op: "submit", body: "Sync is hard", consent: true });
    call({ op: "run", adapter: "local" });
    expect(() => call({ op: "run", adapter: "sample" })).toThrow(
      "already in progress",
    );
    await vi.waitFor(() =>
      expect(call({ op: "list" }).proposals[0]?.sources).toHaveLength(2),
    );
    const result = { findings: [candidate] };
    expect(() => validateResearch(result, [])).toThrow("UNKNOWN_EVIDENCE");
    expect(() =>
      validateResearch(result, [
        { ...source, report: 1, kind: "public", verification: "" },
      ]),
    ).toThrow("NEEDS_VERIFICATION");
    expect(() =>
      validateResearch({ findings: [{ ...candidate, confidence: null }] }, []),
    ).toThrow();
    vi.stubEnv("FOLIO_MODEL", "test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, opts) => {
        const data = JSON.parse(opts.body);
        expect(data.messages[1].content).not.toContain("Unavailable");
        expect(data.messages[1].content).toContain("Sync is hard");
        expect(data.tools).toBeUndefined();
        return Response.json({ message: { content: JSON.stringify(result) } });
      }),
    );
    call({ op: "run", adapter: "ollama" });
    await vi.waitFor(() =>
      expect(call({ op: "list" }).runs[0].status).toBe("complete"),
    );
    expect(() => call({ op: "brief", version: 2 })).toThrow("NOT_APPROVED");
    call({ op: "approve", version: 2 });
    expect(() => call({ op: "brief", version: 1 })).toThrow("NOT_APPROVED");
    expect(call({ op: "brief", version: 2 }).brief).toContain(
      candidate.criterion,
    );
    const link = {
      op: "link",
      version: 2,
      ref: "a".repeat(40),
      checks: "verified",
    };
    call(link);
    expect(() => call(link)).toThrow("ALREADY_LINKED");
    db.run("UPDATE research_runs SET status='running'");
    const recovery = new Feedback(db);
    expect(recovery.call(actor, { op: "list" })).toMatchObject({
      runs: [{ status: "failed" }, { status: "failed" }],
    });
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    db.db.close();
  }
});
