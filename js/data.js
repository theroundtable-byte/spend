// Data adapter. Two backends behind one interface:
//   live  -> Cloudflare Worker in /worker (cfg.apiUrl): verified totals + leaderboard from Stripe webhooks
//   demo  -> browser-local numbers + clearly-labeled SAMPLE rows (nothing here is real money)
const LS = "spend.demo.v1";
const SAMPLE = [
  { name: "Example Whale", cents: 50000 }, { name: "Sample Baller", cents: 25000 }, { name: "Placeholder Pete", cents: 10000 },
  { name: "Test Tycoon", cents: 5000 }, { name: "Mock Millionaire", cents: 2000 }
];
function readLocal() { try { return JSON.parse(localStorage.getItem(LS)) || { spends: [] }; } catch { return { spends: [] }; } }

export function createData(cfg) {
  const live = !!cfg.apiUrl;
  const api = cfg.apiUrl.replace(/\/$/, "");
  return {
    live,
    async stats() {
      if (live) {
        const r = await fetch(api + "/stats", { cache: "no-store" });
        if (!r.ok) throw new Error("stats " + r.status);
        const j = await r.json();
        return { demo: false, totalCents: j.total_cents | 0, count: j.count | 0,
          rows: (j.leaderboard || []).slice(0, 10).map((x) => ({ name: x.name || "Anonymous", cents: x.amount_cents | 0 })) };
      }
      const d = readLocal();
      const mine = d.spends.map((s) => ({ name: s.name || "You", cents: s.cents, mine: true }));
      const rows = [...SAMPLE.map((s) => ({ ...s, sample: true })), ...mine].sort((a, b) => b.cents - a.cents).slice(0, 10);
      return { demo: true, totalCents: d.spends.reduce((a, s) => a + s.cents, 0), count: d.spends.length, rows };
    },
    addLocal(cents, name) {
      const d = readLocal(); d.spends.push({ cents, name: name || "", ts: Date.now() }); d.spends = d.spends.slice(-50);
      localStorage.setItem(LS, JSON.stringify(d));
    },
    resetLocal() { localStorage.removeItem(LS); },
    async receipt(sessionId) {           // verified amount from the webhook-backed worker
      if (!live) return null;
      const r = await fetch(api + "/receipt?id=" + encodeURIComponent(sessionId), { cache: "no-store" });
      if (!r.ok) return null; return r.json();
    }
  };
}
