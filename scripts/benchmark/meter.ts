import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { rules } from "./briefs";
export const model = "gpt-6.3-astra",
  effort = "low";
export const bytes = (s: string) => Buffer.byteLength(s);
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export type Usage = {
  input: number;
  cached: number | null;
  output: number;
  reasoning: number | null;
  total: number;
};
export function usage(u: any): Usage | null {
  if (
    !u ||
    ![u.input_tokens, u.output_tokens].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    return null;
  const {
    input_tokens: input,
    output_tokens: output,
    cached_input_tokens: cached,
    reasoning_output_tokens: reasoning,
  } = u;
  if (cached > input || reasoning > output) return null;
  return {
    input,
    cached: cached ?? null,
    output,
    reasoning: reasoning ?? null,
    total: input + output,
  };
}
export type Call = {
  stage: string;
  attempt: number;
  bytes: number;
  promptHash: string;
  contextBytes: number;
  ms: number;
  compactions: number;
  errors: number;
  skillsWarnings: number;
  tools: string[];
  usage: Usage | null;
  ok: boolean;
};
export async function ask(
  cwd: string,
  calls: Call[],
  stage: string,
  task: string,
  context: string,
  attempt: number,
  profile: string[] = [],
  instructions = rules,
  timeout = 150000,
) {
  const prompt = [instructions, task, context].join("\n");
  const call: Call = {
    stage,
    attempt,
    bytes: bytes(prompt),
    promptHash: hash(prompt),
    contextBytes: bytes(context),
    ms: 0,
    compactions: 0,
    errors: 0,
    skillsWarnings: 0,
    tools: [],
    usage: null,
    ok: false,
  };
  calls.push(call);
  const t = Date.now();
  const child = spawn(
    "codex",
    [
      "exec",
      "--json",
      "--ignore-user-config",
      "--no-subagents",
      "--no-read-memories",
      "--ephemeral",
      "--web-search",
      "disabled",
      "--sandbox",
      "read-only",
      "--model",
      model,
      "--effort",
      effort,
      ...profile,
      "-",
    ],
    { cwd, windowsHide: true, timeout },
  );
  const done = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  let answer = "",
    turns = 0;
  child.stderr.resume();
  child.stdin.on("error", () => call.errors++);
  child.stdin.end(prompt);
  for await (const line of createInterface({ input: child.stdout })) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      call.errors++;
      continue;
    }
    if (event.type === "turn.completed") {
      turns++;
      call.usage = usage(event.usage);
    }
    if (event.type === "error" || event.type === "turn.failed") call.errors++;
    if (event.type === "item.completed") {
      const i = event.item;
      if (i.type === "agent_message") answer = i.text;
      else if (i.type === "error") {
        if (i.message?.startsWith("Exceeded skills context budget"))
          call.skillsWarnings++;
        else call.errors++;
      } else if (i.type === "context_compaction") call.compactions++;
      else if (i.type !== "reasoning") call.tools.push(i.type);
    }
  }
  const code = await done;
  call.ms = Date.now() - t;
  if (turns !== 1) call.usage = null;
  call.ok = code === 0 && !!answer && !call.tools.length;
  console.log(
    stage,
    attempt,
    call.usage,
    call.errors,
    call.tools,
    "bytes",
    bytes(answer),
  );
  if (child.signalCode && call.ms >= timeout)
    throw Error("Codex timed out after " + timeout / 1000 + " seconds");
  if (!call.ok) throw Error("model call failed or used unexpected tools");
  return answer
    .trim()
    .replace(/^```(?:html|json)?\s*/i, "")
    .replace(/\s*```$/, "");
}
