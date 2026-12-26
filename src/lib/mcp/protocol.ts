// A small MCP server over plain HTTP (the "Streamable HTTP" transport, answered as JSON).
// Each request stands alone: no sessions and no server-sent events, which suits Vercel's functions.

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
export const SERVER_INFO = { name: "shelf-life", title: "Shelf Life", version: "1.0.0" };

export const INSTRUCTIONS = [
  "Shelf Life is this family's meal plan app. Weeks run Sunday to Saturday in the household's time zone.",
  "A day can hold several things (a main, a side, a typed note like 'Leftovers').",
  "The grocery list is built from the week's recipes plus weekly staples and one-off items, split by store (like Aldi and Trader Joe's) and by section.",
  "A new list week starts on Saturday, so Saturday and Sunday shopping see the same list.",
  "Recipes can be flagged Zero Effort (low energy dinners) and Kid's Choice (meals the kids like and eat).",
  "Look up ids with get_week_plan, search_recipes or get_grocery_list before changing things. Dates are YYYY-MM-DD.",
].join(" ");

export type JsonSchema = Record<string, unknown>;

export type ToolAnnotations = {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
};

export type Tool<C> = {
  name: string;
  title: string;
  description: string;
  inputSchema: JsonSchema;
  annotations: ToolAnnotations;
  run: (args: Record<string, unknown>, ctx: C) => Promise<unknown>;
};

/** An error the person can act on, shown to the assistant as the tool's result rather than a crash. */
export class ToolError extends Error {}

type JsonRpcId = string | number | null;
type JsonRpcMessage = { jsonrpc?: unknown; id?: JsonRpcId; method?: unknown; params?: unknown };

const err = (id: JsonRpcId, code: number, message: string) => ({ jsonrpc: "2.0" as const, id, error: { code, message } });
const ok = (id: JsonRpcId, result: unknown) => ({ jsonrpc: "2.0" as const, id, result });

export function negotiateVersion(requested: unknown): string {
  return typeof requested === "string" && PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0];
}

/** What a tool returns, as MCP content: readable JSON text, plus the same data as structured content. */
export function toolResult(value: unknown, isError = false) {
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 1);
  const result: { content: { type: "text"; text: string }[]; isError?: boolean; structuredContent?: unknown } = {
    content: [{ type: "text", text }],
  };
  if (value && typeof value === "object" && !Array.isArray(value)) result.structuredContent = value;
  if (isError) result.isError = true;
  return result;
}

/**
 * Answers one JSON-RPC message. Returns null for notifications (no id), which get no answer.
 * `ctx` is only made when a tool runs, so listing tools never touches the database.
 */
export async function handleMessage<C>(msg: JsonRpcMessage, tools: Tool<C>[], ctx: () => Promise<C>) {
  const isNotification = msg.id === undefined;
  const id: JsonRpcId = msg.id ?? null;
  if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return isNotification ? null : err(id, -32600, "Invalid request");
  }
  if (isNotification) return null;
  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;

  switch (msg.method) {
    case "initialize":
      return ok(id, {
        protocolVersion: negotiateVersion(params.protocolVersion),
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, {
        tools: tools.map((t) => ({
          name: t.name,
          title: t.title,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { title: t.title, ...t.annotations },
        })),
      });
    case "tools/call": {
      const tool = tools.find((t) => t.name === params.name);
      if (!tool) return err(id, -32602, `Unknown tool: ${String(params.name)}`);
      const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Record<string, unknown>;
      try {
        return ok(id, toolResult(await tool.run(args, await ctx())));
      } catch (e) {
        if (e instanceof ToolError) return ok(id, toolResult(e.message, true));
        console.error(JSON.stringify({ event: "mcp_tool_error", tool: tool.name, message: (e as Error).message }));
        return ok(id, toolResult("Something went wrong in Shelf Life. Try again in a moment.", true));
      }
    }
    case "resources/list":
      return ok(id, { resources: [] });
    case "prompts/list":
      return ok(id, { prompts: [] });
    default:
      return err(id, -32601, `Method not found: ${msg.method}`);
  }
}

/** Answers a POST body: one message or a batch. Null means nothing to send back (only notifications). */
export async function handleBody<C>(body: unknown, tools: Tool<C>[], ctx: () => Promise<C>) {
  if (Array.isArray(body)) {
    if (body.length === 0) return err(null, -32600, "Empty batch");
    const answers = (await Promise.all(body.map((m) => handleMessage(m as JsonRpcMessage, tools, ctx)))).filter((a) => a !== null);
    return answers.length ? answers : null;
  }
  if (!body || typeof body !== "object") return err(null, -32700, "Parse error");
  return handleMessage(body as JsonRpcMessage, tools, ctx);
}

// Small argument readers. Each throws a ToolError the assistant can read and fix.

export function str(args: Record<string, unknown>, key: string, opts: { required?: boolean; max?: number } = {}): string | null {
  const v = args[key];
  if (v === undefined || v === null || v === "") {
    if (opts.required) throw new ToolError(`"${key}" is required.`);
    return null;
  }
  if (typeof v !== "string") throw new ToolError(`"${key}" must be text.`);
  const s = v.trim();
  if (opts.required && !s) throw new ToolError(`"${key}" is required.`);
  return s.slice(0, opts.max ?? 2000) || null;
}

export function bool(args: Record<string, unknown>, key: string): boolean | null {
  const v = args[key];
  if (v === undefined || v === null) return null;
  if (typeof v !== "boolean") throw new ToolError(`"${key}" must be true or false.`);
  return v;
}

export function int(args: Record<string, unknown>, key: string, min: number, max: number): number | null {
  const v = args[key];
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) throw new ToolError(`"${key}" must be a number.`);
  return Math.min(Math.max(Math.round(n), min), max);
}

export function strList(args: Record<string, unknown>, key: string, opts: { required?: boolean; max?: number } = {}): string[] {
  const v = args[key];
  if (v === undefined || v === null) {
    if (opts.required) throw new ToolError(`"${key}" is required.`);
    return [];
  }
  const list = (Array.isArray(v) ? v : [v]).filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean);
  if (opts.required && list.length === 0) throw new ToolError(`"${key}" needs at least one entry.`);
  return list.slice(0, opts.max ?? 200).map((s) => s.slice(0, 500));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuid(args: Record<string, unknown>, key: string): string {
  const v = str(args, key, { required: true })!;
  if (!UUID.test(v)) throw new ToolError(`"${key}" isn't a Shelf Life id. Look it up first.`);
  return v;
}

export function uuidList(args: Record<string, unknown>, key: string): string[] {
  const list = strList(args, key, { required: true, max: 100 });
  const bad = list.find((v) => !UUID.test(v));
  if (bad) throw new ToolError(`"${bad}" isn't a Shelf Life id. Look it up with get_grocery_list first.`);
  return list;
}
