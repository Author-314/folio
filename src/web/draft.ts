import { assign, pointer, type Design } from "../shared/design";

export type Edits = Record<string, unknown>;
function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function preview(base: Design, edits: Edits) {
  if (!Object.keys(edits).length) return base;
  const draft = structuredClone(base);
  for (const [path, value] of Object.entries(edits)) assign(draft, path, value);
  return draft;
}

// Preserve independent changes to other style properties when a draft is rebased.
function changes(base: Design, edits: Edits) {
  const fields: Edits = {};
  for (const [path, value] of Object.entries(edits)) {
    const saved = pointer(base, path);
    if (same(saved, value)) continue;
    if (!/\/style$|\/at\/\d+$/.test(path)) {
      fields[path] = value;
      continue;
    }
    const style = value as Edits;
    for (const key of new Set([
      ...Object.keys(saved ?? {}),
      ...Object.keys(style),
    ])) {
      if (!same(saved?.[key], style[key]))
        fields[path + "/" + key] = style[key];
    }
  }
  return fields;
}

export function patch(base: Design, edits: Edits) {
  const set: Edits = {},
    remove: string[] = [];
  for (const [path, value] of Object.entries(changes(base, edits))) {
    const slash = path.lastIndexOf("/"),
      parent = path.slice(0, slash);
    if (value === undefined) remove.push(path);
    else if (!pointer(base, parent)) set[parent] = edits[parent];
    else set[path] = value;
  }
  return { set, remove };
}

export function rebase(base: Design, latest: Design, edits: Edits) {
  const fields = changes(base, edits),
    merged: Edits = {};
  for (const path of Object.keys(edits)) {
    const parent = path.slice(0, path.lastIndexOf("/"));
    if (!pointer(latest, parent))
      throw Error(
        "The edited layer was removed. Copy your values before discarding.",
      );
    if (Object.hasOwn(fields, path)) {
      if (path.endsWith("/children")) {
        const existing = pointer(latest, path);
        if (
          !Array.isArray(existing) ||
          !same([...existing].sort(), [...(fields[path] as string[])].sort())
        )
          throw Error(
            "The section list changed. Review the latest order before moving layers.",
          );
      }
      merged[path] = fields[path];
    } else if (/\/style$|\/at\/\d+$/.test(path)) {
      const style = { ...pointer(latest, path) };
      for (const [k, v] of Object.entries(fields)) {
        if (!k.startsWith(path + "/")) continue;
        const name = k.slice(path.length + 1);
        if (v === undefined) delete style[name];
        else style[name] = v;
      }
      merged[path] = style;
    }
  }
  return merged;
}
export function mergeEdits(old: Edits, changes: Edits) {
  const next = structuredClone(old);
  for (const [path, value] of Object.entries(changes)) {
    const parent = Object.keys(next).find((k) => path.startsWith(k + "/"));
    if (parent) assign(next[parent], path.slice(parent.length), value);
    else {
      for (const key of Object.keys(next))
        if (key.startsWith(path + "/")) delete next[key];
      next[path] = structuredClone(value);
    }
  }
  return next;
}
