import type { Operation } from "../server/contract";
import type { Task, Design } from "../shared/design";

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public current?: number,
  ) {
    super(message);
  }
}
export async function api(path: string, data?: unknown) {
  const raw = data instanceof File;
  const response = await fetch(
    "/api/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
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
export function read(id: string): Promise<Review> {
  return api("design", { op: "read", id, full: true } satisfies Operation);
}
export function design(
  data: Extract<Operation, { op: "patch" | "approve" }>,
): Promise<{ rev: number }> {
  return api("design", data);
}
export type Session = {
  actor: string;
  repo: string;
  role: string;
  label: string;
  agent?: { actor: string; lastSeen?: string };
  designs: { name?: string; id: string; rev: number }[];
  assets: string[];
};
