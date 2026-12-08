// SPEND backend — Cloudflare Worker + KV (free tier). No dependencies.
//   POST /webhook   Stripe -> checkout.session.completed  (signature verified)
//   GET  /stats     { total_cents, count, leaderboard:[{name, amount_cents, ts}] }
//   GET  /receipt   ?id=<checkout session id>  -> { amount_cents, name, ts }   (verified amount for the rain)
// Secrets/vars (see README): STRIPE_WEBHOOK_SECRET (secret), ALLOWED_ORIGIN (var), BLOCKED_WORDS (optional var, comma list)
// KV binding: SPEND_KV

const TOP_N = 10, TOLERANCE_S = 300;
const enc = new TextEncoder();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
function safeEqual(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export async function verifyStripeSignature(body, header, secret, now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i), p.slice(i + 1)]; }));
  const t = parts.t; const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length) return false;
  if (Math.abs(now / 1000 - Number(t)) > TOLERANCE_S) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, enc.encode(`${t}.${body}`)));
  return sigs.some((s) => safeEqual(s, expected));
}

// client_reference_id = "n" + base64url(utf8 name)   (set by the site)
export function decodeName(ref, blocked = "") {
  if (!ref || ref[0] !== "n") return "";
  try {
    const b64 = ref.slice(1).replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    let name = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    name = name.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
    const bad = blocked.split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
    if (bad.some((w) => name.toLowerCase().includes(w))) return "";
    return name;
  } catch { return ""; }
}

function cors(env) {
  return { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
}
const json = (obj, env, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cors(env), ...extra } });

async function record(session, env) {
  const id = session.id;
  if (await env.SPEND_KV.get("s:" + id)) return "duplicate";                    // Stripe retries -> idempotent
  if (session.payment_status !== "paid") return "unpaid";
  if ((session.currency || "").toLowerCase() !== "usd") return "non-usd";
  const cents = session.amount_total | 0; if (cents <= 0) return "zero";
  const entry = { id, amount_cents: cents, name: decodeName(session.client_reference_id, env.BLOCKED_WORDS || ""), ts: Date.now() };
  await env.SPEND_KV.put("s:" + id, JSON.stringify(entry), { expirationTtl: 60 * 60 * 24 * 30 });   // receipt lookups only need ~30 days
  const agg = JSON.parse((await env.SPEND_KV.get("agg")) || '{"total_cents":0,"count":0,"top":[]}');
  agg.total_cents += cents; agg.count += 1;
  agg.top.push({ name: entry.name || "Anonymous", amount_cents: cents, ts: entry.ts });
  agg.top.sort((a, b) => b.amount_cents - a.amount_cents || a.ts - b.ts); agg.top = agg.top.slice(0, TOP_N);
  await env.SPEND_KV.put("agg", JSON.stringify(agg));
  return "recorded";
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    if (url.pathname === "/webhook" && req.method === "POST") {
      const body = await req.text();
      if (!(await verifyStripeSignature(body, req.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) return new Response("bad signature", { status: 400 });
      let evt; try { evt = JSON.parse(body); } catch { return new Response("bad json", { status: 400 }); }
      if (evt.type === "checkout.session.completed" || evt.type === "checkout.session.async_payment_succeeded") await record(evt.data.object, env);
      return new Response("ok");
    }
    if (url.pathname === "/stats" && req.method === "GET") {
      const agg = JSON.parse((await env.SPEND_KV.get("agg")) || '{"total_cents":0,"count":0,"top":[]}');
      return json({ total_cents: agg.total_cents, count: agg.count, leaderboard: agg.top }, env, 200, { "Cache-Control": "public, max-age=15" });
    }
    if (url.pathname === "/receipt" && req.method === "GET") {
      const id = url.searchParams.get("id") || "";
      if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return json({ error: "bad id" }, env, 400);
      const raw = await env.SPEND_KV.get("s:" + id);
      return raw ? json(JSON.parse(raw), env, 200, { "Cache-Control": "no-store" }) : json({ error: "not found" }, env, 404, { "Cache-Control": "no-store" });
    }
    return json({ ok: true, service: "spend-api" }, env);
  }
};
