import { blood } from "./blood.ts";
import { properties } from "../shared/design.ts";
import schema from "../../design.v2.schema.json" with { type: "json" };
import legacySchema from "../../design.schema.json" with { type: "json" };
import { database, Store, type Actor } from "./db.ts";
import { operations, ensure, help, example } from "./contract.ts";
import { canonical, safeUrl, style } from "./domain.ts";
import { planBatch } from "./batch.ts";
export class Service extends Store {
  call(who: Actor, input: unknown): any {
    const parsed = operations.safeParse(input);
    ensure(parsed.success, "BAD_REQUEST", parsed.error?.message);
    const o = parsed.data;
    return this.tx(
      () => {
        this.access(who);
        const result = blood("design", [who, o], {
          ...database(this),
          canonical,
          style,
          safeUrl,
          schema: () => schema,
          legacy: () => legacySchema,
          properties: () => properties,
          help: () => help,
          example: () => example,
        });
        if (
          o.op === "tasks" &&
          !o.id &&
          result.tasks.length > 1 &&
          !this.one(
            "SELECT 1 FROM implementation_tasks WHERE repo=? AND status='claimed'",
            who.repo,
          )
        ) {
          const batch = planBatch(
            result.tasks,
            ({ id, rev }) =>
              this.one<{ brief?: string }>(
                "SELECT json_extract(content,'$.project.brief') brief FROM design_revisions WHERE id=? AND rev=?",
                id,
                rev,
              )?.brief,
          );
          if (batch) result.batch = batch;
        }
        return result;
      },
      blood<boolean>("readOnly", [o.op]) ? "read" : "write",
    );
  }
}
