import { blood } from "./blood.ts";
import { properties } from "../shared/design.ts";
import schema from "../../design.v2.schema.json" with { type: "json" };
import legacySchema from "../../design.schema.json" with { type: "json" };
import { database, Store, type Actor } from "./db.ts";
import { operations, ensure, help, example } from "./contract.ts";
import { canonical, safeUrl, style } from "./domain.ts";
export class Service extends Store {
  call(who: Actor, input: unknown): any {
    const parsed = operations.safeParse(input);
    ensure(parsed.success, "BAD_REQUEST", parsed.error?.message);
    const o = parsed.data;
    return this.tx(
      () => {
        this.access(who);
        return blood("design", [who, o], {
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
      },
      blood<boolean>("readOnly", [o.op]) ? "read" : "write",
    );
  }
}
