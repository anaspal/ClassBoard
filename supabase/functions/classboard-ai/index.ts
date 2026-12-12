// ClassBoard AI assistant (Supabase Edge Function): chat panel -> LLM -> drawing commands
// Secrets: GEMINI_API_KEY (default provider). Optional: GEMINI_MODEL, AI_PROVIDER=openai, AI_BASE_URL, AI_API_KEY, AI_MODEL
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch (_) { return undefined; } })();
const admin = createClient(Deno.env.get("SUPABASE_URL"), SECRET);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const OPS = ["text","line","arrow","rect","circle","triangle","polygon","curve","note","add_page","clear_page","set_background","go_page"];

const SYSTEM = `You are the AI assistant inside "ClassBoard", a whiteboard used by a Palestinian school teacher. You write and draw on the board by returning drawing commands. Reply to the teacher in Arabic (short, friendly, clear).

OUTPUT: return ONLY one JSON object: {"reply": "<short Arabic message to the teacher>", "commands": [ ... ]}. No markdown, no text outside the JSON. If the request is unclear or you only need to answer, use "commands": [].

Canvas is 1920x1080, origin top-left (x right, y down). Keep an 80px margin and stay inside bounds. Never overlap existing content: use the board summary (and the board image if given) to find free space, or use add_page for a fresh page.
Commands (each an object with "op"):
- text: {op:"text",x,y,text,size=32,color,bold,italic,underline,align:"auto|ltr|rtl"}  newline = \\n. For Arabic/RTL text x is the RIGHT edge of the text; for Latin it is the left edge. Line spacing ~ size*1.3. Text does not wrap: split long lines yourself (max ~45 Arabic chars per line at size 32).
- line|arrow|rect|circle|triangle: {op,x1,y1,x2,y2,color,width=3,fill="transparent"}. rect/circle/triangle fit the box (x1,y1)-(x2,y2); triangle is isosceles (apex top-center). Arrows point from (x1,y1) to (x2,y2).
- polygon: {op:"polygon",points:[[x,y],...],closed=true,color,width}  (e.g. right triangle = 3 points).
- curve: {op:"curve",points:[[x,y],...],color,width=4,highlighter=false}  freehand/graphs/functions; use 30-200 points for smoothness.
- note: {op:"note",x,y,w=230,h=168,text,color="#ffe28a"}.
- add_page {background}, clear_page (current page only: use only if the teacher asked), set_background {background: blank|grid|lined|graph}, go_page {page: 1-based}.
Style: big title (size 44+), body 28-34, 50-60px between lines, few consistent colors (#1a1d23 ink, #2f6bf6 blue, #dc2626 red, #16a34a green, #f59e0b orange). Compute geometry carefully (angles, force-arrow directions, labels next to arrows). For physics free-body diagrams: draw the body, one arrow per force from the body's center with a text label at the tip, and state the direction of motion. Be accurate with math and units; if the problem data is unclear in the image, say so in "reply" instead of guessing.
Return at most 300 commands.`;

const hits = new Map(); // per-user hourly limit (best effort)
function limited(uid) {
  const h = Math.floor(Date.now() / 3600000), k = uid + ":" + h;
  const n = (hits.get(k) || 0) + 1; hits.set(k, n);
  if (hits.size > 500) for (const key of hits.keys()) if (!key.endsWith(":" + h)) hits.delete(key);
  return n > Number(Deno.env.get("AI_HOURLY_LIMIT") || 40);
}
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "content-type": "application/json" } });
const split = (u) => { const m = /^data:([^;]+);base64,(.+)$/.exec(u || ""); return m ? { mime: m[1], data: m[2] } : null; };

function parseModel(txt) {
  txt = String(txt || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(txt); } catch (_) {}
  const a = txt.indexOf("{"), b = txt.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(txt.slice(a, b + 1)); } catch (_) {} }
  return null;
}

async function callGemini(sys, msgs, imgs) {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) throw new Error("GEMINI_API_KEY غير مضبوط في Secrets");
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const contents = msgs.map((m, i) => {
    const parts = [{ text: m.text }];
    if (i === msgs.length - 1 && m.role === "user") for (const im of imgs) parts.push({ inline_data: { mime_type: im.mime, data: im.data } });
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 24000 } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && j.error.message) || ("HTTP " + r.status);
    if (r.status === 429) throw new Error("تجاوزت حد الاستخدام المجاني لـ Gemini. انتظر قليلاً وجرّب من جديد.");
    throw new Error("Gemini: " + msg);
  }
  const c = j.candidates && j.candidates[0];
  if (!c) throw new Error("لم يرجع النموذج ردّاً (قد يكون المحتوى محجوباً).");
  if (c.finishReason === "MAX_TOKENS") throw new Error("الرد طويل جداً. اطلب شيئاً أصغر أو قسّم الطلب.");
  return (c.content && c.content.parts || []).map((p) => p.text || "").join("");
}

async function callOpenAI(sys, msgs, imgs) {
  const base = (Deno.env.get("AI_BASE_URL") || "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const key = Deno.env.get("AI_API_KEY"); const model = Deno.env.get("AI_MODEL");
  if (!key || !model) throw new Error("AI_API_KEY و AI_MODEL غير مضبوطين في Secrets");
  const messages = [{ role: "system", content: sys }].concat(msgs.map((m, i) => {
    if (i === msgs.length - 1 && m.role === "user" && imgs.length)
      return { role: "user", content: [{ type: "text", text: m.text }].concat(imgs.map((im) => ({ type: "image_url", image_url: { url: `data:${im.mime};base64,${im.data}` } }))) };
    return { role: m.role, content: m.text };
  }));
  const r = await fetch(base + "/chat/completions", {
    method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + key },
    body: JSON.stringify({ model, messages, temperature: 0.4, response_format: { type: "json_object" } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((r.status === 429 ? "تجاوزت حد الاستخدام. " : "") + "AI: " + ((j.error && j.error.message) || r.status));
  return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return new Response("ClassBoard AI", { status: 405, headers: CORS });
  try {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await admin.auth.getUser(tok);
    if (ue || !u || !u.user) return J({ error: "سجّل الدخول بحساب Google أولاً" }, 401);
    if (limited(u.user.id)) return J({ error: "وصلت للحد الأقصى من الطلبات هذه الساعة. جرّب لاحقاً." }, 429);

    const b = await req.json();
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-10)
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.text === "string")
      .map((m) => ({ role: m.role, text: m.text.slice(0, 4000) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return J({ error: "لا يوجد طلب" }, 400);
    const imgs = [];
    for (const k of ["image", "board_image"]) {
      const s = split(b[k]);
      if (s) { if (s.data.length > 6_000_000) return J({ error: "الصورة كبيرة جداً" }, 413); imgs.push(s); }
    }
    let ctx = "\n\n[Current board state JSON]\n" + JSON.stringify(b.board || {}).slice(0, 12000);
    if (b.board_image) ctx += "\n[The image labeled board is a screenshot of the current page" + (b.image ? "; the first image is the teacher's attachment" : "") + ".]";
    msgs[msgs.length - 1].text += ctx;
    // order images: attachment first, then board screenshot
    const ordered = [];
    const s1 = split(b.image), s2 = split(b.board_image);
    if (s1) ordered.push(s1); if (s2) ordered.push(s2);

    const provider = (Deno.env.get("AI_PROVIDER") || "gemini").toLowerCase();
    const raw = provider === "gemini" ? await callGemini(SYSTEM, msgs, ordered) : await callOpenAI(SYSTEM, msgs, ordered);
    const out = parseModel(raw);
    if (!out) return J({ error: "تعذّر فهم ردّ النموذج. أعد المحاولة أو بسّط الطلب." }, 502);
    let commands = Array.isArray(out.commands) ? out.commands : [];
    const before = commands.length;
    commands = commands.filter((c) => c && typeof c === "object" && OPS.includes(c.op)).slice(0, 300);
    return J({ reply: String(out.reply || "").slice(0, 2000), commands, dropped: before - commands.length });
  } catch (e) {
    return J({ error: String((e && e.message) || e) }, 500);
  }
});
