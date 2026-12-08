# SPEND.

A joke site with one giant button. Pick an amount, smash **SPEND**, and that much money literally rains down your screen. You get a receipt and a Certificate of Nothing. The money is a **tip to the creator** — you get nothing, no refunds. That is the whole site, and the site says so honestly.

- Live: https://theroundtable-byte.github.io/spend/
- Static site (plain HTML/CSS/JS, no build step, no dependencies), hosted free on GitHub Pages.
- **No "save" feature.** Spend only.

## Status: DEMO MODE until you do the two setups below

| Piece | Works now? |
|---|---|
| Big button, amount chips + custom amount | ✅ |
| Money rain (canvas, count/denominations scale with amount, capped for phones, `prefers-reduced-motion` → calm fade, optional synth sound) | ✅ |
| Receipt for nothing + Certificate of Nothing (PNG download / share) | ✅ |
| Taking real money | ⛔ **Demo** until you paste a Stripe Payment Link (Setup 1). A yellow banner says so. |
| "Total wasted" counter + leaderboard | ⛔ **Demo/sample** until you deploy the Worker (Setup 2). The counter shows only *this browser's* demo spends and the leaderboard shows rows tagged **SAMPLE**. Nothing is faked as real. |

Everything you configure lives in **`js/config.js`**.

---

## Setup 1 — accept real money (Stripe Payment Link, ~10 min, $0 upfront)

Stripe charges **2.9% + 30¢ per payment** and nothing else. That is why the default minimum is **$2** (a $1 tip would lose a third to fees). Change `minAmount` if you disagree.

1. Create / log in to a Stripe account → **Payment links → New**.
2. Choose **Customers choose what to pay**.
3. Name it honestly, e.g. **"Certificate of Nothing (tip)"**. Description: *"A tip to the creator of SPEND. You receive nothing but a joke receipt and certificate. Non-refundable."* — keep the word *tip* and say plainly that nothing is delivered. Stripe is wary of "selling nothing" with no description; being upfront about it being a tip/novelty is what keeps the account safe. Set the minimum to $2 (or whatever `minAmount` is) and the maximum to $10,000 (Stripe's default cap).
4. **After the payment → Don't show confirmation page → redirect** to exactly:
   `https://theroundtable-byte.github.io/spend/?paid=1&session_id={CHECKOUT_SESSION_ID}`
   (leave `{CHECKOUT_SESSION_ID}` literally as-is; Stripe fills it in.) This is what triggers the rain + receipt when they come back.
5. Create the link, copy its URL (`https://buy.stripe.com/...`).
6. Paste it into `js/config.js` → `paymentUrl: "https://buy.stripe.com/..."`, commit and push. Pages redeploys in about a minute and the DEMO banner disappears.

How it works: the site sends the visitor to your link with `?prefilled_amount=<cents>` (their chosen amount — they can still edit it on Stripe) and, if they typed a name, `&client_reference_id=n<base64url(name)>`. After paying, Stripe redirects back and the rain plays for the paid amount.

> Test first with Stripe **test mode** (a `test_` payment link and Stripe's test card 4242 4242 4242 4242). Switch to the live link when happy.

**Prefer Ko-fi / Buy Me a Coffee?** Paste that URL into `paymentUrl` instead. It works as a plain redirect (the amount-prefill and the return-to-site rain are Stripe-only, so the rain plays as a short teaser before the redirect, and the real counter/leaderboard won't work).

## Setup 2 — the real "total wasted" counter + leaderboard ($0: Cloudflare Worker + KV)

GitHub Pages is static and can't remember anything, so the counter needs a tiny backend. The free route is a Cloudflare Worker (in `worker/`) that Stripe calls after each payment. It verifies Stripe's signature, stores the total, the top 10 spends, and a per-payment record (used so the rain/receipt shows the **verified** amount, not just what the browser claims).

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up) and Node.js on any computer.

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create SPEND_KV      # prints an id -> paste it into wrangler.toml (id = "...")
npx wrangler deploy                            # prints https://spend-api.<you>.workers.dev
```

Then in Stripe → **Developers → Webhooks → Add endpoint**:
- Endpoint URL: `https://spend-api.<you>.workers.dev/webhook`
- Events: `checkout.session.completed` (and `checkout.session.async_payment_succeeded` if you enable bank debits)
- Copy the endpoint's **Signing secret** (`whsec_...`), then:

```bash
npx wrangler secret put STRIPE_WEBHOOK_SECRET   # paste the whsec_ value
```

Finally set `apiUrl: "https://spend-api.<you>.workers.dev"` in `js/config.js`, commit, push. The counter and leaderboard now show real, webhook-verified numbers (the SAMPLE rows and DEMO tags go away).

Optional: set `BLOCKED_WORDS = "word1,word2"` in `worker/wrangler.toml` `[vars]` — leaderboard names containing those show as "Anonymous". Names are also stripped of control chars/`<>`, capped at 24 chars, and always rendered as plain text on the site.

Run the worker's tests anytime: `node worker/test.mjs` (fake KV + a correctly signed fake Stripe event).

### Free-tier limits & honest caveats
- Cloudflare Workers free: 100k requests/day. KV free: 100k reads/day, **1,000 writes/day** (each payment = 2 writes → ~500 payments/day). If SPEND ever goes that viral you'll be happy to upgrade ($5/mo).
- Totals use read-modify-write on one KV key; two payments landing in the *same instant* could very rarely drop one from the counter (the money is still in Stripe). Fine for a joke site.
- Refunds/chargebacks made in Stripe do **not** reduce the counter. Counter = "total wasted", not accounting. Stripe is your source of truth.
- Test-mode and live-mode webhooks have different signing secrets; use the matching one.

## Files

```
index.html           the page (SEO/OG meta in <head>)
css/style.css        design
js/config.js         ← the one config spot (payment link, worker URL, amounts)
js/app.js            UI, spend flow, Stripe return handling, receipt overlay
js/rain.js           canvas money rain (sprites pre-rendered, rAF loop, caps)
js/receipt.js        draws receipt + certificate on canvas (downloadable PNG)
js/data.js           data adapter: live (Worker) or demo (browser-local + SAMPLE rows)
js/sound.js          tiny WebAudio coin sounds (mute button in header)
worker/              Cloudflare Worker (+ wrangler.toml, test.mjs)
tools/               source HTML used to render og.png and the touch icon
fonts/               Archivo Black, Space Grotesk, Space Mono (SIL OFL)
```

## Rain math
`items = round(4 × amount^0.55)` (≈ 4 at $1, 50 at $100, 180 at $1,000), capped at 650 on desktop / 340 on phones; duration grows with `log10(amount)` from ~2s to ~8s. Bill denominations ($1–$100 + coins) are weighted by the average value per item, so bigger spends rain bigger bills.

## Run locally
`python3 -m http.server 8000` then open http://localhost:8000. No build step.

## Reset demo data
Footer link "reset demo data" (demo mode only), or clear localStorage keys starting with `spend.`.
