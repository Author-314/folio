import type { Request, Response } from "express";
import type { Actor } from "./db.ts";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { Service } from "./service.ts";
import { Fault, ensure, help, operations } from "./contract.ts";
const inputSchema = {
  ...z.toJSONSchema(operations, { target: "draft-7" }),
  type: "object" as const,
};

function seen(s: Service, actor: Actor) {
  // Presence is displayed to the second. Avoid a durable write for each read in a burst.
  const now = Date.now();
  s.run(
    "UPDATE actors SET lastSeen=? WHERE actor=? AND (lastSeen IS NULL OR lastSeen<=?)",
    new Date(now).toISOString(),
    actor.actor,
    new Date(now - 1000).toISOString(),
  );
}
export function designServer(s: Service, actor: Actor) {
  ensure(actor.role === "agent", "FORBIDDEN");
  const server = new Server(
    { name: "folio", version: "1.1.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "design",
        description:
          help +
          " After handoff call progress with the same pin and event {kind:changed,file} or {kind:testing|passed|failed,check}. Public relative source paths only. Use tasks without id for automatic batching. Keep batch.items in one session with sequential handoffs. For canvas use describe focus=pages. For edits read only the required node.",
        inputSchema,
      },
    ],
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      ensure(params.name === "design", "UNKNOWN_TOOL");
      seen(s, actor);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(s.call(actor, params.arguments)),
          },
        ],
      };
    } catch (e) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify(
              e instanceof Fault ? e.json() : { code: "INTERNAL" },
            ),
          },
        ],
      };
    }
  });
  return server;
}
export async function handleMcp(
  s: Service,
  actor: Actor,
  req: Request,
  res: Response,
) {
  const server = designServer(s, actor);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => void server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
