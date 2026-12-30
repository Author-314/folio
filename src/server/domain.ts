import { Ajv2020 } from "ajv/dist/2020.js";
import formats from "ajv-formats";
import { lexer, parse } from "css-tree";
import schema2 from "../../design.v2.schema.json" with { type: "json" };
import schema from "../../design.schema.json" with { type: "json" };
import { properties, type Design } from "../shared/design.ts";
import { ensure } from "./contract.ts";
const ajv = new Ajv2020({ strict: false, ownProperties: true });
formats(ajv);
export const valid = ajv.compile<Design>(schema);
const valid2 = ajv.compile<Design>(schema2);
export function canonical(d: Design) {
  const check = d.v === 2 ? valid2 : valid;
  ensure(check(d), "INVALID_DESIGN", ajv.errorsText(check.errors));
}
export function safeUrl(raw: string, route = false) {
  ensure(
    /^(?:\/(?!\/)|https:\/\/)/.test(raw) && !/[\\\s\u0000-\u001f%]/.test(raw),
    "UNSAFE_URL",
    raw,
  );
  const url = URL.parse(raw, "http://internal");
  ensure(
    url &&
      !url.username &&
      !url.password &&
      (raw.startsWith("/")
        ? url.origin === "http://internal" &&
          raw === url.pathname + url.search + url.hash
        : url.origin === "https://example.com"),
    "UNSAFE_URL",
    raw,
  );
  if (route)
    ensure(
      /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(raw),
      "INVALID_ROUTE",
      raw,
    );
}
export function style(k: string, v: string) {
  ensure(
    properties.includes(k) &&
      v.length <= 256 &&
      !/[;{}\\@!/*]|(?:url|var|env|attr|image|expression)\s*\(/i.test(v),
    "UNSAFE_STYLE",
    k,
  );
  let ok = false;
  try {
    ok = !lexer.matchProperty(k, parse(v, { context: "value" })).error;
  } catch {}
  ensure(ok, "UNSAFE_STYLE", k + " = " + v);
}
export type Edit = { path: string; old?: unknown; new?: unknown };
