import { describe, expect, it } from "vitest";
import { handleBody, handleMessage, negotiateVersion, str, strList, ToolError, uuidList, type Tool } from "@/lib/mcp/protocol";
import { TOOLS } from "@/lib/mcp/tools";

type Ctx = { n: number };
const echo: Tool<Ctx> = {
  name: "echo",
  title: "Echo",
  description: "Echoes",
  inputSchema: { type: "object", properties: { text: { type: "string" } } },
  annotations: { readOnlyHint: true },
  run: async (args, ctx) => ({ said: str(args, "text", { required: true }), n: ctx.n }),
};
const broken: Tool<Ctx> = { ...echo, name: "broken", run: async () => { throw new Error("db down"); } };
const picky: Tool<Ctx> = { ...echo, name: "picky", run: async () => { throw new ToolError("Pick a day."); } };
const tools = [echo, broken, picky];
const ctx = async () => ({ n: 7 });

describe("handleMessage", () => {
  it("answers initialize with a version both sides know", async () => {
    const a = (await handleMessage({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, tools, ctx)) as {
      result: { protocolVersion: string; capabilities: unknown; serverInfo: { name: string } };
    };
    expect(a.result.protocolVersion).toBe("2025-06-18");
    expect(a.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(a.result.serverInfo.name).toBe("shelf-life");
    expect(negotiateVersion("1999-01-01")).toBe("2025-11-25");
  });
  it("lists tools without making the context", async () => {
    let made = false;
    const a = (await handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" }, tools, async () => {
      made = true;
      return { n: 0 };
    })) as { result: { tools: { name: string; annotations: { title: string } }[] } };
    expect(a.result.tools.map((t) => t.name)).toEqual(["echo", "broken", "picky"]);
    expect(a.result.tools[0].annotations.title).toBe("Echo");
    expect(made).toBe(false);
  });
  it("runs a tool and returns text plus structured content", async () => {
    const a = (await handleMessage({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "echo", arguments: { text: "hi" } } }, tools, ctx)) as {
      result: { content: { text: string }[]; structuredContent: unknown; isError?: boolean };
    };
    expect(a.result.structuredContent).toEqual({ said: "hi", n: 7 });
    expect(JSON.parse(a.result.content[0].text)).toEqual({ said: "hi", n: 7 });
    expect(a.result.isError).toBeUndefined();
  });
  it("turns bad arguments and failures into readable tool errors", async () => {
    const missing = (await handleMessage({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "echo", arguments: {} } }, tools, ctx)) as {
      result: { content: { text: string }[]; isError: boolean };
    };
    expect(missing.result).toMatchObject({ isError: true });
    expect(missing.result.content[0].text).toContain('"text" is required');
    const picked = (await handleMessage({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "picky" } }, tools, ctx)) as {
      result: { content: { text: string }[] };
    };
    expect(picked.result.content[0].text).toBe("Pick a day.");
    const crashed = (await handleMessage({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "broken" } }, tools, ctx)) as {
      result: { content: { text: string }[] };
    };
    expect(crashed.result.content[0].text).not.toContain("db down");
  });
  it("reports unknown tools and methods as JSON-RPC errors", async () => {
    expect(await handleMessage({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "nope" } }, tools, ctx)).toMatchObject({ error: { code: -32602 } });
    expect(await handleMessage({ jsonrpc: "2.0", id: 8, method: "sampling/whatever" }, tools, ctx)).toMatchObject({ error: { code: -32601 } });
    expect(await handleMessage({ id: 9, method: "ping" }, tools, ctx)).toMatchObject({ error: { code: -32600 } });
  });
  it("gives no answer to notifications", async () => {
    expect(await handleMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, tools, ctx)).toBeNull();
  });
});

describe("handleBody", () => {
  it("answers batches, leaving out notifications", async () => {
    const a = await handleBody(
      [
        { jsonrpc: "2.0", id: 1, method: "ping" },
        { jsonrpc: "2.0", method: "notifications/initialized" },
      ],
      tools,
      ctx,
    );
    expect(a).toEqual([{ jsonrpc: "2.0", id: 1, result: {} }]);
    expect(await handleBody([{ jsonrpc: "2.0", method: "notifications/initialized" }], tools, ctx)).toBeNull();
    expect(await handleBody("x", tools, ctx)).toMatchObject({ error: { code: -32700 } });
  });
});

describe("argument readers", () => {
  it("cleans lists and checks ids", () => {
    expect(strList({ items: [" milk ", "", 3, "eggs"] }, "items")).toEqual(["milk", "eggs"]);
    expect(strList({ items: "milk" }, "items")).toEqual(["milk"]);
    expect(() => uuidList({ ids: ["nope"] }, "ids")).toThrow(ToolError);
    expect(uuidList({ ids: ["0f8fad5b-d9cb-469f-a165-70867728950e"] }, "ids")).toHaveLength(1);
  });
});

describe("Shelf Life tools", () => {
  it("each has a unique name, a description, an object schema and hints", () => {
    const names = TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of TOOLS) {
      expect(t.name).toMatch(/^[a-z_]{3,40}$/);
      expect(t.description.length).toBeGreaterThan(30);
      expect(t.inputSchema.type).toBe("object");
      expect(typeof t.annotations.readOnlyHint).toBe("boolean");
      for (const req of (t.inputSchema.required as string[] | undefined) ?? []) {
        expect(Object.keys(t.inputSchema.properties as object)).toContain(req);
      }
    }
  });
  it("marks only the reading tools as read-only", () => {
    const readOnly = TOOLS.filter((t) => t.annotations.readOnlyHint).map((t) => t.name).sort();
    expect(readOnly).toEqual(["get_grocery_list", "get_recipe", "get_week_plan", "list_household_supplies", "list_week_templates", "search_recipes"]);
  });
});
