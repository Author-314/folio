import type { Design } from "../shared/design";
import { blood } from "../shared/blood";
export type Edits = Record<string, unknown>;
export const preview = (base: Design, edits: Edits) =>
  blood<Design>("preview", [base, edits]);
export const patch = (base: Design, edits: Edits) =>
  blood<{ set: Edits; remove: string[] }>("patch", [base, edits]);
export const rebase = (base: Design, latest: Design, edits: Edits) =>
  blood<Edits>("rebase", [base, latest, edits]);
export const mergeEdits = (old: Edits, changes: Edits) =>
  blood<Edits>("mergeEdits", [old, changes]);
