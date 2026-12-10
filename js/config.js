/* ==========================================================================
   SPEND — the ONE place to configure the site.
   Edit this file, commit, push. GitHub Pages redeploys in ~1 minute.
   (Full walkthrough: README.md)
   ========================================================================== */
window.SPEND_CONFIG = {
  // 1) PAYMENTS ------------------------------------------------------------
  // Paste your Stripe Payment Link here (https://buy.stripe.com/...).
  // Create it with "Customers choose what to pay". While this is "" the site
  // runs in DEMO MODE: rain + receipts work, NO money moves, and a banner says so.
  paymentUrl: "https://buy.stripe.com/7sYdR9dNfddZaUNfjm3ks00",

  // 2) COUNTER + LEADERBOARD BACKEND ----------------------------------------
  // Base URL of the Cloudflare Worker in /worker (e.g. "https://spend-api.yourname.workers.dev").
  // While this is "" the counter and leaderboard use clearly-labeled demo data.
  apiUrl: "https://spend-api.theroundtable-byte.workers.dev",

  // 3) SITE ------------------------------------------------------------------
  siteUrl: "https://theroundtable-byte.github.io/spend/",
  currency: "USD",
  minAmount: 2,        // Stripe's fee is 2.9% + 30¢, so $1 loses a third to fees. Lower it if you like.
  maxAmount: 10000,    // Stripe's default max for pay-what-you-want links is $10,000.
  presets: [2, 5, 10, 25, 100, 500, 1000],
  defaultAmount: 25
};
