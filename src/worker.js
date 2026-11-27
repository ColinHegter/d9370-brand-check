// District 9370 Brand Check proof of concept: Cloudflare Worker.
// Serves the web page (from /public), a JSON API and an MCP endpoint for AI assistants.
// Secrets (set in Cloudflare, never in code): ANTHROPIC_API_KEY, ACCESS_CODE (optional).
import { RULES, RULES_VERSION, USES, buildPrompt, cleanColours, normalise, parseJson, verdict } from "./rules.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, x-access-code, mcp-session-id, mcp-protocol-version",
};
const MCP_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8", ...CORS } });

function sameString(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function authorised(request, env, url) {
  if (!env.ACCESS_CODE) return true;
  const given = request.headers.get("x-access-code")
    || (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")
    || url.searchParams.get("code") || "";
  return sameString(given.trim(), env.ACCESS_CODE);
}

function b64FromBuffer(buf) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Accepts a data: URL, raw base64 (with media_type), or an https URL to an image.
async function readImage(image, mediaType) {
  if (typeof image !== "string" || !image) throw new HttpError(400, "An image is required.");
  if (/^https:\/\//i.test(image)) {
    const r = await fetch(image, { redirect: "follow" });
    if (!r.ok) throw new HttpError(400, `Could not fetch the image URL (status ${r.status}).`);
    const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!TYPES.has(type)) throw new HttpError(400, "The URL is not a PNG, JPEG, WebP or GIF image.");
    const buf = await r.arrayBuffer();
    if (buf.byteLength > MAX_IMAGE_BYTES) throw new HttpError(413, "Image is larger than 5 MB.");
    return { type, data: b64FromBuffer(buf) };
  }
  let type = (mediaType || "").toLowerCase(), data = image;
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(image);
  if (m) { type = m[1].toLowerCase(); data = m[2]; }
  data = data.replace(/\s/g, "");
  if (!TYPES.has(type)) throw new HttpError(400, "Image must be PNG, JPEG, WebP or GIF; give media_type for raw base64.");
  if (data.length * 0.75 > MAX_IMAGE_BYTES) throw new HttpError(413, "Image is larger than 5 MB.");
  if (!/^[A-Za-z0-9+/]+=*$/.test(data)) throw new HttpError(400, "Image data is not valid base64.");
  return { type, data };
}

async function callClaude(env, model, messages) {
  const r = await fetch((env.API_BASE || "https://api.anthropic.com") + "/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 4096, messages }),
  });
  if (!r.ok) {
    console.log("Anthropic API error", r.status, (await r.text()).slice(0, 500));
    if (r.status === 401) throw new HttpError(502, "The AI service rejected the API key. Check ANTHROPIC_API_KEY in Cloudflare.");
    if (r.status === 404) throw new HttpError(502, `The AI model "${model}" was not found. Check MODEL in wrangler.jsonc.`);
    if (r.status === 429) throw new HttpError(429, "The AI service is busy or the spending limit was reached. Please try again shortly.");
    throw new HttpError(502, "The AI review could not be completed.");
  }
  const d = await r.json();
  return { text: (d.content || []).filter(c => c.type === "text").map(c => c.text).join(""), stop_reason: d.stop_reason || "" };
}

function tryParse(text) {
  try { return normalise(parseJson(text)); } catch { return null; }
}

async function brandCheck(env, input) {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(500, "The service is not configured: ANTHROPIC_API_KEY is missing.");
  // ChatGPT custom GPT Actions pass uploaded or generated files as openaiFileIdRefs with a download link.
  const ref = Array.isArray(input.openaiFileIdRefs) ? input.openaiFileIdRefs[0] : null;
  const source = input.image || (ref && (ref.download_link || ref.url)) || "";
  const img = await readImage(source, input.media_type || (ref && ref.mime_type));
  const colours = cleanColours(input.colours);
  const intendedUse = USES[input.intended_use] ? input.intended_use : "social";
  const prompt = buildPrompt({ intendedUse, entityName: input.entity_name, colours });
  const model = env.MODEL || "claude-sonnet-5-5";

  const userTurn = { role: "user", content: [
    { type: "image", source: { type: "base64", media_type: img.type, data: img.data } },
    { type: "text", text: prompt },
  ] };

  // First attempt.
  const first = await callClaude(env, model, [userTurn]);
  if (first.stop_reason === "refusal") throw new HttpError(422, "The AI declined to review this image.");
  let report = tryParse(first.text);

  // If the reply was not valid JSON (extra text, or cut off), ask once more for the JSON only.
  if (!report) {
    console.log("Unreadable AI reply (attempt 1)", JSON.stringify({ stop_reason: first.stop_reason, length: first.text.length, start: first.text.slice(0, 300), end: first.text.slice(-300) }));
    const retry = first.text.trim()
      ? [userTurn, { role: "assistant", content: first.text.trim() }, { role: "user", content: "Your reply could not be read as JSON. Reply again with ONLY the JSON object described above: valid JSON, all 15 findings, no other text, no code fences. Keep observations short." }]
      : [userTurn];
    const second = await callClaude(env, model, retry);
    report = tryParse(second.text);
    if (!report) {
      console.log("Unreadable AI reply (attempt 2)", JSON.stringify({ stop_reason: second.stop_reason, length: second.text.length, start: second.text.slice(0, 300), end: second.text.slice(-300) }));
      throw new HttpError(502, second.stop_reason === "max_tokens"
        ? "The AI reply was too long and was cut off. Please try again."
        : "The AI reply could not be read. Please try again.");
    }
  }
  const [code, label] = verdict(report);
  return {
    verdict: code,
    verdict_label: label,
    ...report,
    colours,
    intended_use: intendedUse,
    rules_version: RULES_VERSION,
    model,
    notice: "District 9370 proof of concept. Not an official Rotary International tool. Results are advisory.",
  };
}

// ---------- MCP (Streamable HTTP, stateless JSON responses) ----------
const TOOL = {
  name: "brand_check",
  title: "Rotary brand check (District 9370 prototype)",
  description: "Audits an image that uses Rotary, Rotaract or Interact logos against Rotary Brand Center rules (15 checks). Returns an overall verdict and pass/warn/fail/unsure per rule, with fixes. Call it before returning any image that includes a Rotary logo, fix every fail or warn, and check again. Prototype: results are advisory.",
  inputSchema: {
    type: "object",
    required: ["image"],
    properties: {
      image: { type: "string", description: "The image as a data URL, raw base64 (with media_type), or an https URL." },
      media_type: { type: "string", enum: ["image/png", "image/jpeg", "image/webp", "image/gif"], description: "Needed only for raw base64." },
      intended_use: { type: "string", enum: Object.keys(USES), description: "Where the image will be used." },
      entity_name: { type: "string", description: "Official club, district or zone name, to check spelling." },
    },
  },
};

async function handleRpc(m, env) {
  const isNotification = m == null || m.id === undefined || m.id === null;
  const ok = result => ({ jsonrpc: "2.0", id: m.id, result });
  const err = (code, message) => ({ jsonrpc: "2.0", id: m?.id ?? null, error: { code, message } });
  if (!m || m.jsonrpc !== "2.0" || typeof m.method !== "string") return isNotification ? null : err(-32600, "Invalid request");
  if (isNotification) return null;
  switch (m.method) {
    case "initialize": {
      const asked = m.params?.protocolVersion;
      return ok({
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "d9370-brand-check", title: "Brand Check (District 9370 prototype)", version: "0.1.0" },
        instructions: "Use brand_check on any image containing a Rotary, Rotaract or Interact logo before showing it to the user. Fix every 'fail' or 'warn' and check again.",
      });
    }
    case "ping": return ok({});
    case "tools/list": return ok({ tools: [TOOL] });
    case "tools/call": {
      if (m.params?.name !== "brand_check") return err(-32602, "Unknown tool");
      try {
        const result = await brandCheck(env, m.params.arguments || {});
        return ok({ content: [{ type: "text", text: JSON.stringify(result, null, 2) }], structuredContent: result });
      } catch (e) {
        return ok({ content: [{ type: "text", text: `Brand check failed: ${e.message}` }], isError: true });
      }
    }
    default: return err(-32601, "Method not found");
  }
}

async function mcp(request, env) {
  if (request.method !== "POST") return new Response("Use POST for MCP requests.", { status: 405, headers: { allow: "POST", ...CORS } });
  let msg;
  try { msg = await request.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
  const batch = Array.isArray(msg) ? msg : [msg];
  const out = [];
  for (const m of batch) { const r = await handleRpc(m, env); if (r) out.push(r); }
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return json(Array.isArray(msg) ? out : out[0]);
}

// ---------- OpenAPI description (for ChatGPT custom GPT Actions and other tools) ----------
function openapi(origin) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Brand Check (District 9370 prototype)",
      version: "0.1.0",
      description: "Audits an image that uses Rotary, Rotaract or Interact logos against Rotary Brand Center rules. Not an official Rotary International tool; results are advisory.",
    },
    servers: [{ url: origin }],
    paths: {
      "/api/check": {
        post: {
          operationId: "brandCheck",
          summary: "Check an image's use of Rotary logos",
          description: "Send the image (as openaiFileIdRefs, an https URL, a data URL or base64). Returns a verdict, a result for each of 15 rules, and a correction_prompt to fix problems.",
          security: [{ accessCode: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: {
              type: "object",
              properties: {
                openaiFileIdRefs: { type: "array", items: { type: "string" }, description: "The image file to check (ChatGPT fills this in)." },
                image: { type: "string", description: "Alternative to openaiFileIdRefs: https URL, data URL or base64 of the image." },
                media_type: { type: "string", enum: ["image/png", "image/jpeg", "image/webp", "image/gif"] },
                intended_use: { type: "string", enum: Object.keys(USES) },
                entity_name: { type: "string", description: "Official club, district or zone name." },
              },
            } } },
          },
          responses: { "200": { description: "Brand check report", content: { "application/json": { schema: { type: "object" } } } } },
        },
      },
    },
    components: { securitySchemes: { accessCode: { type: "apiKey", in: "header", name: "x-access-code" } } },
  };
}

// ---------- Router ----------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS" && (path.startsWith("/api/") || path === "/mcp")) return new Response(null, { status: 204, headers: CORS });

    try {
      if (path === "/api/rules" && request.method === "GET") {
        return json({
          rules: RULES.map(([id, title, detail]) => ({ id, title, detail })),
          uses: USES,
          rules_version: RULES_VERSION,
          access_code_required: Boolean(env.ACCESS_CODE),
        });
      }
      if (path === "/openapi.json" && request.method === "GET") return json(openapi(url.origin));
      if (path === "/api/check") {
        if (request.method !== "POST") throw new HttpError(405, "Use POST.");
        if (!authorised(request, env, url)) throw new HttpError(401, "A valid access code is required.");
        let body;
        try { body = await request.json(); } catch { throw new HttpError(400, "Send a JSON body."); }
        return json(await brandCheck(env, body || {}));
      }
      if (path === "/mcp") {
        if (!authorised(request, env, url)) return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "A valid access code is required." } }, 401);
        return mcp(request, env);
      }
    } catch (e) {
      return json({ error: e.message || "Unexpected error." }, e.status || 500);
    }
    return env.ASSETS.fetch(request);
  },
};
