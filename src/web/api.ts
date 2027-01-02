import type { Operation } from "../server/contract";
import type { Task, Design } from "../shared/design";

export const desktop = import.meta.env.MODE === "desktop";
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public current?: number,
  ) {
    super(message);
  }
}
export async function api(
  path: string,
  data?: unknown,
  signal?: AbortSignal,
  version?: string,
) {
  const raw = data instanceof File;
  const response = await fetch(
    "/api/" + path,
    data === undefined
      ? {
          signal,
          headers: version ? { "X-Board-Version": version } : undefined,
        }
      : {
          method: "POST",
          signal,
          headers: {
            "Content-Type": raw
              ? path === "models"
                ? "model/gltf-binary"
                : data.type
              : "application/json",
          },
          body: raw ? data : JSON.stringify(data),
        },
  );
  if (response.status === 204) return;
  const result = await response.json();
  if (!response.ok)
    throw new ApiError(
      result.code,
      result.message ?? result.code,
      result.current,
    );
  return result;
}
export type Review = {
  target?: "root" | "showroom";
  design: Design;
  chosen?: string;
  task?: Task;
};
export function read(id: string, signal?: AbortSignal): Promise<Review> {
  return api(
    "design",
    { op: "read", id, full: true } satisfies Operation,
    signal,
  );
}
export function design(
  data: Extract<Operation, { op: "patch" | "approve" }>,
): Promise<{ rev: number }> {
  return api("design", data);
}
export type Session = {
  frames?: Record<string, string>;
  figma?: string;
  running?: string;
  summary?: { id: string; message: string };
  version: string;
  actor: string;
  repo: string;
  role: string;
  label: string;
  agent?: { actor: string; lastSeen?: string };
  designs: {
    name?: string;
    id: string;
    rev: number;
    task?: string;
    status?: Task["status"];
  }[];
  events?: ActivityEvent[];
  assets: string[];
};
export type ActivityEvent = {
  seq: number;
  project: string;
  rev: number;
  task?: string;
  created: string;
  status:
    | Task["status"]
    | "codex_started"
    | "codex_action"
    | "codex_file"
    | "codex_failed"
    | "codex_finished"
    | "codex_stopped"
    | "draft"
    | "changed"
    | "testing"
    | "passed"
    | "failed";
  value?: string;
};
