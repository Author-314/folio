import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import type schema from "../design.v2.schema.json";

// All frame and timeline fields are required. Keep their bounds in the prompt.
export function pageContext(contract: {
  example: { set: unknown };
  properties: string[];
  timeline: typeof schema.$defs.timeline;
  $defs: Pick<typeof schema.$defs, "frame">;
  transition: string;
  repo: string;
  more: string;
}) {
  const { repo, more, example, properties, timeline, $defs, ...pages } = contract;
  return JSON.stringify(
    {
      ...pages,
      example: example.set,
      properties: properties.join(" "),
      transition: pages.transition + " All timeline and frame fields required.",
      timeline: timeline.properties,
      frame: $defs.frame.properties,
    },
    (_, value) => {
      if (value?.type === "number")
        return `number ${value.minimum}..${value.maximum}`;
      if (value?.$ref === "#/$defs/frame") return "frame";
      return value;
    },
  );
}

// Only for isolated, text-in/artifact-out Codex calls. Interactive MCP sessions
// retain their skills, plugins and tools. Never change the user's config.
export function artifactArgs(root = join(homedir(), ".agents", "skills")) {
  const args = ["--disable", "plugins", "--disable", "shell_tool"];
  if (!existsSync(root)) return args;
  const names = new Set(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && e.name === "SKILL.md")
      .map((e) => basename(e.parentPath))
      .filter((name) => /^[a-z0-9_-]+$/i.test(name)),
  );
  let config = "skills.config=[";
  for (const name of [...names].sort()) {
    const item = "{name='" + name + "',enabled=false}";
    // Leave room for the rest of the command on Windows.
    if (config.length + item.length > 24000) break;
    config += (config.endsWith("[") ? "" : ",") + item;
  }
  if (!config.endsWith("[")) args.push("-c", config + "]");
  return args;
}

const replacement =
  /^Change (?:only )?(?:the )?(?:visible )?([a-z][a-z0-9_-]*) ([a-z][a-z0-9_-]*) ("(?:[^"\\]|\\.)*") to ("(?:[^"\\]|\\.)*")\.(?: Keep all functionality and styling\.)?$/;

// A caller must still submit this patch at the inspected revision and obtain
// approval. Ambiguous prose, components and stale text require normal review.
export function exactEdit(task: string, variant: string) {
  const match = replacement.exec(task.trim());
  if (!match || !/^[a-z][a-z0-9_-]*$/.test(variant)) return null;
  const [, screen, node, before, after] = match;
  let old: string, value: string;
  try {
    old = JSON.parse(before);
    value = JSON.parse(after);
  } catch {
    return null;
  }
  if (!old || !value || old === value) return null;
  return {
    query: { variant, screen, node },
    set(
      current: { rev: number; value?: { t: string; text?: string } },
      base: number,
    ) {
      if (current.rev !== base) throw Error("Revision changed before edit");
      if (current.value?.t !== "text" || current.value.text !== old)
        throw Error("Text does not match the requested edit");
      return {
        ["/variants/" +
        variant +
        "/screens/" +
        screen +
        "/nodes/" +
        node +
        "/text"]: value,
      };
    },
  };
}

// Folio supplies these attributes at render time. Native HTML attributes
// on a design node fail validation and would require another model call.
export const formHints =
  ' For forms use only t, name, label and optional style on input nodes. Name "email" already generates a required email control. Never add type, required, placeholder or value. Use plain px spacing without calculations, slashes or CSS functions. Breakpoint keys in at must be positive integer strings like "768".';
