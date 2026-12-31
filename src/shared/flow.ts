import type { Design, Variant } from "./design";
import { blood } from "./blood";
export const uid = () => "id" + crypto.randomUUID().slice(0, 12);
export const start = (v: Variant) => blood<string>("start", [v]);
export const resolvePage = (v: Variant, to: string) =>
  blood<string | undefined>("resolve", [v, to]);
export function projectPatch(id: string, name: string, brief: string) {
  return blood<{
    op: "patch";
    id: string;
    base: number;
    set: Record<string, unknown>;
  }>("projectPatch", [id, name, brief]);
}

type Edge = {
  from: string;
  path: string;
  origin: string;
  label: string;
  to: string;
  end?: string;
};
export const flow = (d: Design, key: string) =>
  blood<{ edges: Edge[]; unreachable: string[] }>("flow", [d, key]);
export const upgrade = (d: Design) =>
  blood<{
    "/project": { name: string; brief: string };
    "/variants": Design["variants"];
  }>("upgrade", [d]);
export function changePage(
  d: Design,
  key: string,
  page: string,
  route: string | null,
  replacement?: string,
) {
  return blood<Record<string, unknown>>("changePage", [
    d,
    key,
    page,
    route,
    replacement,
  ]);
}
