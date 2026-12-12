// ClassBoard MCP server (Supabase Edge Function) — Streamable HTTP, JSON-RPC 2.0
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch (_) { return undefined; } })();
const sb = createClient(Deno.env.get("SUPABASE_URL"), SECRET);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, mcp-session-id, mcp-protocol-version, accept",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
};
const OPS = ["text","line","arrow","rect","circle","triangle","polygon","curve","note","add_page","clear_page","set_background","go_page"];

const SPEC = `Canvas is 1920x1080, origin top-left (x right, y down). Keep an 80px margin and stay inside bounds.
Commands (each an object with "op"):
- text: {op:"text",x,y,text,size=32,color,bold,italic,underline,align:"auto|ltr|rtl"}  newline = \\n. For Arabic/RTL text x is the RIGHT edge of the text; for Latin it is the left edge. Line spacing ~ size*1.3.
- line|arrow|rect|circle|triangle: {op,x1,y1,x2,y2,color,width=3,fill="transparent"}. rect/circle/triangle fit the box (x1,y1)-(x2,y2); triangle is isosceles (apex top-center).
- polygon: {op:"polygon",points:[[x,y],...],closed=true,color,width}  (e.g. right triangle = 3 points).
- curve: {op:"curve",points:[[x,y],...],color,width=4,highlighter=false}  freehand/graphs/functions; use many points (30-200) for smoothness.
- note: {op:"note",x,y,w=230,h=168,text,color="#ffe28a"} sticky note.
- add_page {background}, clear_page (current page only), set_background {background: blank|grid|lined|graph}, go_page {page: 1-based}.
Layout tips: big title (size 44+), body 28-34, 50-60px between lines, few consistent colors (#1a1d23 ink, #2f6bf6 blue, #dc2626 red, #16a34a green). Send many commands in ONE draw call. Call get_board first if the board may already contain content.`;

const normCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const CODE_PROP = { type: "string", description: "Connection code the teacher gives you (e.g. K7M2QX9P)" };
const TOOLS = [
  { name: "get_board", description: "Read the current board state: page number, background, and a summary of elements with their coordinates. " + "Use before drawing next to existing content.",
    inputSchema: { type: "object", properties: { code: CODE_PROP }, required: ["code"] } },
  { name: "draw", description: "Write/draw on the teacher's whiteboard by sending a batch of commands. " + SPEC,
    inputSchema: { type: "object", properties: { code: CODE_PROP, commands: { type: "array", items: { type: "object", properties: { op: { type: "string", enum: OPS } }, required: ["op"] }, description: "Commands to run in order (max 400)" } }, required: ["code", "commands"] } },
  { name: "add_page", description: "Add a new blank page after the last page and switch to it.",
    inputSchema: { type: "object", properties: { code: CODE_PROP, background: { type: "string", enum: ["blank", "grid", "lined", "graph"] } }, required: ["code"] } },
  { name: "clear_page", description: "Erase everything on the CURRENT page only (the teacher can undo). Other pages are never touched.",
    inputSchema: { type: "object", properties: { code: CODE_PROP }, required: ["code"] } },
  { name: "set_background", description: "Change the current page background.",
    inputSchema: { type: "object", properties: { code: CODE_PROP, background: { type: "string", enum: ["blank", "grid", "lined", "graph"] } }, required: ["code", "background"] } },
  { name: "go_to_page", description: "Switch the board to page N (1-based).",
    inputSchema: { type: "object", properties: { code: CODE_PROP, page: { type: "number" } }, required: ["code", "page"] } },
];

async function session(code) {
  code = normCode(code);
  if (code.length !== 8) throw new Error("Invalid code. Ask the teacher to press 'ربط بـ Ai' on the board and send the 8-character code.");
  const { data, error } = await sb.from("ai_sessions").select("code,summary,expires_at").eq("code", code).maybeSingle();
  if (error) throw new Error("Server error: " + error.message);
  if (!data || new Date(data.expires_at) < new Date()) throw new Error("Code not found or expired. Ask the teacher to start the link again from the board.");
  return data;
}

async function send(code, commands) {
  const s = await session(code);
  if (!Array.isArray(commands) || !commands.length) throw new Error("commands must be a non-empty array");
  if (commands.length > 400) throw new Error("Max 400 commands per call");
  for (const c of commands) if (!c || typeof c !== "object" || !OPS.includes(c.op)) throw new Error("Unknown op: " + JSON.stringify(c && c.op));
  const cmd = { commands };
  if (JSON.stringify(cmd).length > 200000) throw new Error("Batch too large; split it into smaller calls");
  const { data, error } = await sb.from("ai_commands").insert({ code: s.code, cmd }).select("id").single();
  if (error) throw new Error("Could not queue commands: " + error.message);
  for (let i = 0; i < 40; i++) { // up to ~14s for the board to confirm
    await new Promise((r) => setTimeout(r, 350));
    const r = await sb.from("ai_commands").select("consumed,result").eq("id", data.id).single();
    if (r.data && r.data.consumed) return JSON.stringify(r.data.result);
  }
  return JSON.stringify({ ok: false, error: "The board did not confirm. It may be closed or offline; ask the teacher to check the board is open." });
}

async function callTool(name, a) {
  switch (name) {
    case "get_board": return JSON.stringify((await session(a.code)).summary || {});
    case "draw": return await send(a.code, a.commands);
    case "add_page": return await send(a.code, [{ op: "add_page", background: a.background }]);
    case "clear_page": return await send(a.code, [{ op: "clear_page" }]);
    case "set_background": return await send(a.code, [{ op: "set_background", background: a.background }]);
    case "go_to_page": return await send(a.code, [{ op: "go_page", page: a.page }]);
    default: throw new Error("Unknown tool: " + name);
  }
}

async function handle(m) {
  const { id, method, params } = m;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  if (id === undefined) return null; // notification
  switch (method) {
    case "initialize":
      return ok({ protocolVersion: (params && params.protocolVersion) || "2025-03-26", capabilities: { tools: {} },
        serverInfo: { name: "classboard", version: "1.0.0" },
        instructions: "Controls a teacher's ClassBoard whiteboard. The teacher gives you a connection code; pass it as `code` in every tool call. Use `draw` with batches of commands." });
    case "ping": return ok({});
    case "tools/list": return ok({ tools: TOOLS });
    case "tools/call": {
      try {
        const text = await callTool(params.name, params.arguments || {});
        return ok({ content: [{ type: "text", text }] });
      } catch (e) {
        return ok({ content: [{ type: "text", text: String(e.message || e) }], isError: true });
      }
    }
    default: return fail(-32601, "Method not found: " + method);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response("ClassBoard MCP server", { status: req.method === "GET" ? 405 : 404, headers: CORS });
  let body;
  try { body = await req.json(); } catch (_) {
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }), { status: 400, headers: { ...CORS, "content-type": "application/json" } });
  }
  const msgs = Array.isArray(body) ? body : [body];
  const out = (await Promise.all(msgs.map(handle))).filter(Boolean);
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return new Response(JSON.stringify(Array.isArray(body) ? out : out[0]), { headers: { ...CORS, "content-type": "application/json" } });
});
