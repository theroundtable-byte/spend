// node worker/test.mjs  — runs the worker against a fake KV with a correctly-signed fake Stripe event.
import worker, { verifyStripeSignature, decodeName } from "./worker.js";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
const store = new Map();
const env = { SPEND_KV: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) }, STRIPE_WEBHOOK_SECRET: "whsec_test", ALLOWED_ORIGIN: "https://x.github.io", BLOCKED_WORDS: "badword" };
const b64u = (s) => Buffer.from(s).toString("base64url");
const evt = (id, cents, ref, extra = {}) => JSON.stringify({ type: "checkout.session.completed", data: { object: { id, amount_total: cents, currency: "usd", payment_status: "paid", client_reference_id: ref, ...extra } } });
const sign = (body, secret = "whsec_test", t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
const post = (body, sig) => worker.fetch(new Request("https://w/webhook", { method: "POST", body, headers: { "stripe-signature": sig } }), env);
const get = async (p) => { const r = await worker.fetch(new Request("https://w" + p), env); return [r.status, await r.json()]; };

let b = evt("cs_live_aaaaaaaaaaaa", 2500, "n" + b64u("Big Ballér"));
assert.equal((await post(b, sign(b))).status, 200);
assert.equal((await post(b, sign(b))).status, 200);                       // retry: idempotent
b = evt("cs_live_bbbbbbbbbbbb", 100000, "n" + b64u("badword guy")); await post(b, sign(b));
b = evt("cs_live_cccccccccccc", 500, undefined); await post(b, sign(b));
b = evt("cs_live_dddddddddddd", 900, null, { payment_status: "unpaid" }); await post(b, sign(b));
b = evt("cs_live_eeeeeeeeeeee", 900, null, { currency: "eur" }); await post(b, sign(b));
let [s, j] = await get("/stats");
assert.equal(j.total_cents, 103000); assert.equal(j.count, 3);
assert.deepEqual(j.leaderboard.map((x) => [x.name, x.amount_cents]), [["Anonymous", 100000], ["Big Ballér", 2500], ["Anonymous", 500]]);
[s, j] = await get("/receipt?id=cs_live_aaaaaaaaaaaa"); assert.equal(s, 200); assert.equal(j.amount_cents, 2500); assert.equal(j.name, "Big Ballér");
[s] = await get("/receipt?id=cs_live_zzzzzzzzzzzz"); assert.equal(s, 404);
[s] = await get("/receipt?id=nope"); assert.equal(s, 400);
// bad signature / wrong secret / stale timestamp
b = evt("cs_live_ffffffffffff", 99900, null);
assert.equal((await post(b, sign(b, "whsec_WRONG"))).status, 400);
assert.equal((await post(b, sign(b, "whsec_test", Math.floor(Date.now() / 1000) - 3600))).status, 400);
assert.equal((await post(b, "")).status, 400);
assert.equal((await get("/stats"))[1].count, 3);
assert.equal(await verifyStripeSignature("x", "garbage", "s"), false);
assert.equal(decodeName("n" + b64u("<script>alert(1)</script>x".repeat(5))).includes("<"), false);
console.log("worker tests passed");
